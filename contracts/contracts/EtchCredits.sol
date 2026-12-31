// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// Etch Credits pay for GPUs. 100 credits = 1 dollar.
/// The dollars stay in this contract, so every credit in existence is always fully backed.
/// 4 decimals against the dollar's 6 means one raw unit of each is worth the same.
/// Credits only move between a user and the GPU market. They can't be sent or traded.
contract EtchCredits is ERC20("Etch Credits", "CREDIT"), Ownable {
    using SafeERC20 for IERC20;
    IERC20 public immutable dollar;
    address public gpuMarket;
    bool public cashOutOpen;

    event Converted(address indexed user, uint256 dollars);
    event CashedOut(address indexed user, uint256 dollars);
    event CashOutOpened();
    error NotAllowed(); error Closed();

    constructor(IERC20 d) Ownable(msg.sender) { dollar = d; }
    function decimals() public pure override returns (uint8) { return 4; }
    function setGpuMarket(address m) external onlyOwner { if (gpuMarket != address(0) || m == address(0)) revert NotAllowed(); gpuMarket = m; }
    /// Turns on credits-to-dollars for everyone. Can't be turned off again.
    function openCashOut() external onlyOwner { cashOutOpen = true; emit CashOutOpened(); }

    function convert(uint256 dollars) external {
        _mint(msg.sender, dollars);
        emit Converted(msg.sender, dollars);
        dollar.safeTransferFrom(msg.sender, address(this), dollars);
    }
    /// The owner can always cash out credits the GPU market earned. Users can once it opens.
    function cashOut(uint256 dollars) external {
        if (!cashOutOpen && msg.sender != owner()) revert Closed();
        _burn(msg.sender, dollars);
        emit CashedOut(msg.sender, dollars);
        dollar.safeTransfer(msg.sender, dollars);
    }
    /// The GPU market needs no approval step, so renting is one click. It only pulls from whoever calls rent.
    function allowance(address user, address spender) public view override(ERC20) returns (uint256) {
        return spender == gpuMarket && spender != address(0) ? type(uint256).max : super.allowance(user, spender);
    }
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0) && from != gpuMarket && to != gpuMarket) revert NotAllowed();
        super._update(from, to, value);
    }
}
