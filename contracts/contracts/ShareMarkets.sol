// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// "Will this price be above X on this date?" Each winning share pays 1 tUSD.
/// One contract serves both kinds of market: used card prices (kind 0) and hourly rental prices (kind 1).
/// `card` is the id of the price being tracked and `source` says where that price is read from.
/// Shares can be bought and sold until trading closes. The house seeds a pool so there is
/// always someone to trade with. Every YES + NO pair is backed by 1 tUSD held here.
contract ShareMarkets is Ownable {
    using SafeERC20 for IERC20;
    enum Status { Open, Proposed, Void }
    struct Market {
        string card; string source; uint8 kind; uint64 strikeCents; uint64 closeTime; uint64 settleTime; uint64 finalAt;
        Status status; bool yesWon; bool housePaid; uint64 priceCents; uint256 yesPool; uint256 noPool; string evidence;
    }
    uint256 public constant REVIEW = 1 hours;
    uint256 public constant SETTLE_DEADLINE = 21 days;
    uint256 public constant FEE_BPS = 100;

    IERC20 public immutable token;
    address public resolver;
    uint256 public fees;
    Market[] private _markets;
    /// shares[id][user][true] = YES, [false] = NO
    mapping(uint256 => mapping(address => mapping(bool => uint256))) public shares;

    event Created(uint256 indexed id, string card, uint8 kind, uint64 strikeCents, uint64 closeTime, uint64 settleTime, uint256 seed);
    event Traded(uint256 indexed id, address indexed user, bool yes, bool buy, uint256 shares, uint256 money, uint256 yesPriceAfter);
    event Proposed(uint256 indexed id, uint64 priceCents, bool yesWon, string evidence, uint64 finalAt);
    event Voided(uint256 indexed id);
    event Redeemed(uint256 indexed id, address indexed user, uint256 amount);
    error NotAllowed(); error BadState(); error BadInput(); error Slippage(); error Nothing();

    constructor(IERC20 t, address r) Ownable(msg.sender) { token = t; resolver = r; }
    function setResolver(address r) external onlyOwner { resolver = r; }

    function create(string calldata card, string calldata source, uint8 kind, uint64 strikeCents, uint64 closeTime, uint64 settleTime, uint256 seed)
        external onlyOwner returns (uint256 id)
    {
        if (closeTime <= block.timestamp || settleTime < closeTime || seed < 1e6 || strikeCents == 0 || kind > 1) revert BadInput();
        id = _markets.length;
        Market storage m = _markets.push();
        m.card = card; m.source = source; m.kind = kind; m.strikeCents = strikeCents;
        m.closeTime = closeTime; m.settleTime = settleTime; m.yesPool = seed; m.noPool = seed;
        emit Created(id, card, kind, strikeCents, closeTime, settleTime, seed);
        token.safeTransferFrom(msg.sender, address(this), seed);
    }
    function _live(uint256 id) private view returns (Market storage m) {
        m = _markets[id];
        if (m.status != Status.Open || block.timestamp >= m.closeTime) revert BadState();
    }
    function quoteBuy(uint256 id, bool yes, uint256 money) public view returns (uint256 out, uint256 fee) {
        Market storage m = _markets[id];
        fee = Math.ceilDiv(money * FEE_BPS, 10_000);
        uint256 a = money - fee;
        (uint256 mine, uint256 other) = yes ? (m.yesPool, m.noPool) : (m.noPool, m.yesPool);
        out = mine + a - Math.ceilDiv(mine * other, other + a);
    }
    function quoteSell(uint256 id, bool yes, uint256 amount) public view returns (uint256 money, uint256 fee, uint256 gross) {
        Market storage m = _markets[id];
        (uint256 mine, uint256 other) = yes ? (m.yesPool, m.noPool) : (m.noPool, m.yesPool);
        // solves (mine + amount - gross) * (other - gross) = mine * other
        uint256 b = mine + amount + other;
        gross = (b - Math.sqrt(b * b - 4 * amount * other, Math.Rounding.Ceil)) / 2;
        fee = Math.ceilDiv(gross * FEE_BPS, 10_000);
        money = gross - fee;
    }
    function buy(uint256 id, bool yes, uint256 money, uint256 minShares) external returns (uint256 out) {
        Market storage m = _live(id);
        if (money == 0) revert BadInput();
        uint256 fee;
        (out, fee) = quoteBuy(id, yes, money);
        if (out == 0 || out < minShares) revert Slippage();
        uint256 a = money - fee;
        m.yesPool += a; m.noPool += a;
        if (yes) m.yesPool -= out; else m.noPool -= out;
        shares[id][msg.sender][yes] += out;
        fees += fee;
        emit Traded(id, msg.sender, yes, true, out, money, yesPrice(id));
        token.safeTransferFrom(msg.sender, address(this), money);
    }
    function sell(uint256 id, bool yes, uint256 amount, uint256 minMoney) external returns (uint256 money) {
        Market storage m = _live(id);
        if (amount == 0 || amount > shares[id][msg.sender][yes]) revert BadInput();
        uint256 fee; uint256 gross;
        (money, fee, gross) = quoteSell(id, yes, amount);
        if (money == 0 || money < minMoney) revert Slippage();
        shares[id][msg.sender][yes] -= amount;
        if (yes) m.yesPool += amount; else m.noPool += amount;
        m.yesPool -= gross; m.noPool -= gross;
        fees += fee;
        emit Traded(id, msg.sender, yes, false, amount, money, yesPrice(id));
        token.safeTransfer(msg.sender, money);
    }
    /// Price of a YES share, 1e6 = 1 tUSD. Also reads as the crowd's odds.
    function yesPrice(uint256 id) public view returns (uint256) {
        Market storage m = _markets[id];
        return m.noPool * 1e6 / (m.yesPool + m.noPool);
    }
    /// The resolver posts the price. The contract decides who won. Exactly on the strike is NO.
    function propose(uint256 id, uint64 priceCents, string calldata evidence) external {
        Market storage m = _markets[id];
        if (msg.sender != resolver) revert NotAllowed();
        if (m.status != Status.Open || block.timestamp < m.settleTime || block.timestamp > uint256(m.settleTime) + SETTLE_DEADLINE) revert BadState();
        if (priceCents == 0 || bytes(evidence).length == 0) revert BadInput();
        m.status = Status.Proposed; m.priceCents = priceCents; m.yesWon = priceCents > m.strikeCents;
        m.evidence = evidence; m.finalAt = uint64(block.timestamp + REVIEW);
        emit Proposed(id, priceCents, m.yesWon, evidence, m.finalAt);
    }
    /// Void pays 0.50 per share. Owner before a result is final, anyone if no result came in time.
    function voidMarket(uint256 id) external {
        Market storage m = _markets[id];
        bool ownerOk = msg.sender == owner() && (m.status == Status.Open || (m.status == Status.Proposed && block.timestamp < m.finalAt));
        bool lateOk = m.status == Status.Open && block.timestamp > uint256(m.settleTime) + SETTLE_DEADLINE;
        if (!ownerOk && !lateOk) revert BadState();
        m.status = Status.Void;
        emit Voided(id);
    }
    function _value(Market storage m, uint256 y, uint256 n) private view returns (uint256) {
        if (m.status == Status.Void) return (y + n) / 2;
        if (m.status == Status.Proposed && block.timestamp >= m.finalAt) return m.yesWon ? y : n;
        revert BadState();
    }
    function redeem(uint256 id) external {
        uint256 amount = _value(_markets[id], shares[id][msg.sender][true], shares[id][msg.sender][false]);
        if (amount == 0) revert Nothing();
        delete shares[id][msg.sender][true]; delete shares[id][msg.sender][false];
        emit Redeemed(id, msg.sender, amount);
        token.safeTransfer(msg.sender, amount);
    }
    /// What is left of the house's seed once the market is over.
    function redeemHouse(uint256 id, address to) external onlyOwner {
        Market storage m = _markets[id];
        if (m.housePaid) revert BadState();
        uint256 amount = _value(m, m.yesPool, m.noPool);
        m.housePaid = true;
        token.safeTransfer(to, amount);
    }
    function takeFees(address to) external onlyOwner { uint256 f = fees; fees = 0; token.safeTransfer(to, f); }
    function market(uint256 id) external view returns (Market memory) { return _markets[id]; }
    function marketCount() external view returns (uint256) { return _markets.length; }
}
