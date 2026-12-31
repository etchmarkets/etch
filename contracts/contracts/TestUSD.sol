// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Play money for testnet. 1,000 per wallet per day. No value.
contract TestUSD is ERC20("Test USD", "tUSD") {
    mapping(address => uint256) public nextClaim;
    error TooSoon();
    /// Play money for the deployer to seed demo markets with.
    constructor() { _mint(msg.sender, 1_000_000e6); }
    function decimals() public pure override returns (uint8) { return 6; }
    function claim() external {
        if (block.timestamp < nextClaim[msg.sender]) revert TooSoon();
        nextClaim[msg.sender] = block.timestamp + 1 days;
        _mint(msg.sender, 1_000e6);
    }
}
