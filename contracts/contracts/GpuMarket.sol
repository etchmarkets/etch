// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// Prepaid GPU rental priced per hour and billed per second. The renter's deposit is held here and
/// whatever isn't used goes back. Login details for the machine never go onchain.
contract GpuMarket is Ownable {
    using SafeERC20 for IERC20;
    enum Status { None, Pending, Active, Ended, Cancelled }
    struct Listing { string name; uint128 ratePerHour; uint32 available; bool open; bool instant; }
    struct Rental {
        address renter; uint32 listingId; Status status;
        uint128 rate; uint64 maxSeconds; uint64 requestedAt; uint64 startedAt;
    }
    uint256 public constant START_WINDOW = 15 minutes;
    uint256 public constant MIN_SECONDS = 5 minutes;
    uint256 public constant MAX_SECONDS = 30 days;

    IERC20 public immutable token;
    address public operator;
    uint256 public earned;
    Listing[] public listings;
    Rental[] public rentals;

    event ListingSet(uint256 indexed id, string name, uint256 ratePerHour, uint256 available, bool open, bool instant);
    event Requested(uint256 indexed id, address indexed renter, uint256 indexed listingId, uint256 maxSeconds, uint256 deposit);
    event Started(uint256 indexed id);
    event Ended(uint256 indexed id, uint256 charged, uint256 refunded);
    event Cancelled(uint256 indexed id);
    event OperatorSet(address operator);
    error NotAllowed(); error BadState(); error BadInput(); error SoldOut(); error PriceMoved();

    modifier onlyOperator() { if (msg.sender != operator) revert NotAllowed(); _; }
    constructor(IERC20 t, address op) Ownable(msg.sender) { token = t; operator = op; }

    function setOperator(address op) external onlyOwner { operator = op; emit OperatorSet(op); }
    /// `instant` listings have no machine to wait for (testnet demo): billing starts at payment.
    function addListing(string calldata name, uint128 rate, uint32 available, bool instant) external onlyOperator returns (uint256 id) {
        if (rate == 0) revert BadInput();
        id = listings.length;
        listings.push(Listing(name, rate, available, true, instant));
        emit ListingSet(id, name, rate, available, true, instant);
    }
    /// Price changes never touch rentals that already exist.
    function updateListing(uint256 id, uint128 rate, uint32 available, bool open) external onlyOperator {
        if (rate == 0) revert BadInput();
        Listing storage l = listings[id];
        l.ratePerHour = rate; l.available = available; l.open = open;
        emit ListingSet(id, l.name, rate, available, open, l.instant);
    }
    function rent(uint256 listingId, uint64 maxSeconds, uint128 maxRate) external returns (uint256 id) {
        Listing storage l = listings[listingId];
        if (!l.open || l.available == 0) revert SoldOut();
        if (l.ratePerHour > maxRate) revert PriceMoved();
        if (maxSeconds < MIN_SECONDS || maxSeconds > MAX_SECONDS) revert BadInput();
        l.available--;
        id = rentals.length;
        bool go = l.instant;
        rentals.push(Rental(msg.sender, uint32(listingId), go ? Status.Active : Status.Pending, l.ratePerHour, maxSeconds, uint64(block.timestamp), go ? uint64(block.timestamp) : 0));
        uint256 deposit = _deposit(l.ratePerHour, maxSeconds);
        emit Requested(id, msg.sender, listingId, maxSeconds, deposit);
        if (go) emit Started(id);
        token.safeTransferFrom(msg.sender, address(this), deposit);
    }
    /// Called once the machine is up. Billing starts here, not at payment.
    function start(uint256 id) external onlyOperator {
        Rental storage r = rentals[id];
        if (r.status != Status.Pending || block.timestamp > r.requestedAt + START_WINDOW) revert BadState();
        r.status = Status.Active; r.startedAt = uint64(block.timestamp);
        emit Started(id);
    }
    /// Full refund. Operator any time before start, anyone once the start window is missed.
    function cancel(uint256 id) external {
        Rental storage r = rentals[id];
        if (r.status != Status.Pending) revert BadState();
        if (msg.sender != operator && block.timestamp <= r.requestedAt + START_WINDOW) revert NotAllowed();
        r.status = Status.Cancelled;
        listings[r.listingId].available++;
        emit Cancelled(id);
        token.safeTransfer(r.renter, _deposit(r.rate, r.maxSeconds));
    }
    /// Renter or operator any time, anyone once the paid time is used up.
    function end(uint256 id) external {
        Rental storage r = rentals[id];
        if (r.status != Status.Active) revert BadState();
        if (msg.sender != r.renter && msg.sender != operator && block.timestamp < uint256(r.startedAt) + r.maxSeconds) revert NotAllowed();
        _end(id, r, block.timestamp);
    }
    /// For a machine that died: bill only up to the moment it stopped working.
    function endAt(uint256 id, uint64 stoppedAt) external onlyOperator {
        Rental storage r = rentals[id];
        if (r.status != Status.Active) revert BadState();
        if (stoppedAt < r.startedAt || stoppedAt > block.timestamp) revert BadInput();
        _end(id, r, stoppedAt);
    }
    /// What a rental sets aside: the hourly rate for the whole booked time, rounded up.
    function _deposit(uint256 rate, uint256 secs) private pure returns (uint256) { return (rate * secs + 3599) / 3600; }
    function depositFor(uint256 listingId, uint64 maxSeconds) external view returns (uint256) { return _deposit(listings[listingId].ratePerHour, maxSeconds); }
    function _end(uint256 id, Rental storage r, uint256 at) private {
        uint256 used = at - r.startedAt;
        if (used > r.maxSeconds) used = r.maxSeconds;
        uint256 charged = used * r.rate / 3600;
        uint256 refund = _deposit(r.rate, r.maxSeconds) - charged;
        r.status = Status.Ended;
        listings[r.listingId].available++;
        earned += charged;
        emit Ended(id, charged, refund);
        if (refund > 0) token.safeTransfer(r.renter, refund);
    }
    /// Only money already earned can leave. Live deposits can't be touched.
    function withdraw(address to) external onlyOwner {
        uint256 amount = earned; earned = 0;
        token.safeTransfer(to, amount);
    }
    function listingCount() external view returns (uint256) { return listings.length; }
    function rentalCount() external view returns (uint256) { return rentals.length; }
}
