// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// Pot markets: winners get their stake back and split the losing side, minus a
/// fee taken from the losing side only. If a market can't be settled fairly, everyone is refunded.
contract PotMarkets is Ownable {
    using SafeERC20 for IERC20;
    enum Status { Open, Proposed, Void }
    struct Market {
        string question; string source; uint8 outcomes; Status status; uint8 winner; uint16 feeBps;
        uint64 closeTime; uint64 settleTime; uint64 finalAt; uint256 pot; bool feeTaken; string evidence;
    }
    uint256 public constant REVIEW = 1 hours;
    uint256 public constant SETTLE_DEADLINE = 7 days;
    uint16 public constant MAX_FEE = 500;

    IERC20 public immutable token;
    address public resolver;
    uint16 public feeBps = 200;
    Market[] private _markets;
    mapping(uint256 => mapping(uint8 => uint256)) public pool;
    mapping(uint256 => mapping(address => mapping(uint8 => uint256))) public stake;
    mapping(uint256 => mapping(address => bool)) public claimed;

    event Created(uint256 indexed id, string question, string source, uint8 outcomes, uint64 closeTime, uint64 settleTime);
    event Bet(uint256 indexed id, address indexed user, uint8 outcome, uint256 amount);
    event Proposed(uint256 indexed id, uint8 winner, string evidence, uint64 finalAt);
    event Voided(uint256 indexed id);
    event Claimed(uint256 indexed id, address indexed user, uint256 amount);
    error NotAllowed(); error BadState(); error BadInput(); error Nothing();

    modifier onlyResolver() { if (msg.sender != resolver) revert NotAllowed(); _; }
    constructor(IERC20 t, address r) Ownable(msg.sender) { token = t; resolver = r; }

    function setResolver(address r) external onlyOwner { resolver = r; }
    /// Applies to new markets only.
    function setFee(uint16 bps) external onlyOwner { if (bps > MAX_FEE) revert BadInput(); feeBps = bps; }

    function create(string calldata question, string calldata source, uint8 outcomes, uint64 closeTime, uint64 settleTime)
        external onlyResolver returns (uint256 id)
    {
        if (outcomes < 2 || closeTime <= block.timestamp || settleTime < closeTime) revert BadInput();
        id = _markets.length;
        Market storage m = _markets.push();
        m.question = question; m.source = source; m.outcomes = outcomes; m.feeBps = feeBps;
        m.closeTime = closeTime; m.settleTime = settleTime;
        emit Created(id, question, source, outcomes, closeTime, settleTime);
    }
    function bet(uint256 id, uint8 outcome, uint256 amount) external {
        Market storage m = _markets[id];
        if (m.status != Status.Open || block.timestamp >= m.closeTime) revert BadState();
        if (outcome >= m.outcomes || amount == 0) revert BadInput();
        m.pot += amount; pool[id][outcome] += amount; stake[id][msg.sender][outcome] += amount;
        emit Bet(id, msg.sender, outcome, amount);
        token.safeTransferFrom(msg.sender, address(this), amount);
    }
    /// Posts the result with a link or hash of the data used. Claims open after the review hour.
    function propose(uint256 id, uint8 winner, string calldata evidence) external onlyResolver {
        Market storage m = _markets[id];
        if (m.status != Status.Open || block.timestamp < m.settleTime || block.timestamp > uint256(m.settleTime) + SETTLE_DEADLINE) revert BadState();
        if (winner >= m.outcomes || bytes(evidence).length == 0) revert BadInput();
        m.status = Status.Proposed; m.winner = winner; m.evidence = evidence;
        m.finalAt = uint64(block.timestamp + REVIEW);
        emit Proposed(id, winner, evidence, m.finalAt);
    }
    /// Owner can void before a result is final. Anyone can void if no result came in time.
    function voidMarket(uint256 id) external {
        Market storage m = _markets[id];
        bool ownerOk = msg.sender == owner() && (m.status == Status.Open || (m.status == Status.Proposed && block.timestamp < m.finalAt));
        bool lateOk = m.status == Status.Open && block.timestamp > uint256(m.settleTime) + SETTLE_DEADLINE;
        if (!ownerOk && !lateOk) revert BadState();
        m.status = Status.Void;
        emit Voided(id);
    }
    function _refunds(uint256 id, Market storage m) private view returns (bool) {
        uint256 w = pool[id][m.winner];
        return m.status == Status.Void || w == 0 || w == m.pot;
    }
    function payout(uint256 id, address user) public view returns (uint256 amount) {
        Market storage m = _markets[id];
        if (claimed[id][user]) return 0;
        if (m.status == Status.Open || (m.status == Status.Proposed && block.timestamp < m.finalAt)) return 0;
        if (_refunds(id, m)) {
            for (uint8 i; i < m.outcomes; i++) amount += stake[id][user][i];
            return amount;
        }
        uint256 s = stake[id][user][m.winner];
        uint256 won = pool[id][m.winner];
        uint256 losing = m.pot - won;
        amount = s + (s * (losing - losing * m.feeBps / 10_000)) / won;
    }
    function claim(uint256 id) external {
        uint256 amount = payout(id, msg.sender);
        if (amount == 0) revert Nothing();
        claimed[id][msg.sender] = true;
        emit Claimed(id, msg.sender, amount);
        token.safeTransfer(msg.sender, amount);
    }
    function takeFee(uint256 id, address to) external onlyOwner {
        Market storage m = _markets[id];
        if (m.status != Status.Proposed || block.timestamp < m.finalAt || m.feeTaken || _refunds(id, m)) revert BadState();
        m.feeTaken = true;
        token.safeTransfer(to, (m.pot - pool[id][m.winner]) * m.feeBps / 10_000);
    }
    function market(uint256 id) external view returns (Market memory) { return _markets[id]; }
    function marketCount() external view returns (uint256) { return _markets.length; }
}
