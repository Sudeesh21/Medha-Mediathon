// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * MedicalAccessRegistry.sol
 * Minimal smart contract for decentralized medical record access control
 * Hackathon MVP - Not audited, use for demo only
 */

contract MedicalAccessRegistry {
    // patient => (doctor => (recordHash => encryptedKey))
    mapping(address => mapping(address => mapping(string => string))) public accessKeys;

    // patient => (doctor => (recordHash => timestamp))
    mapping(address => mapping(address => mapping(string => uint256))) public accessGrantedAt;

    // Events for access control audit trail
    event AccessGranted(
        address indexed patient,
        address indexed doctor,
        string indexed recordHash,
        uint256 timestamp
    );

    event AccessRevoked(
        address indexed patient,
        address indexed doctor,
        string indexed recordHash,
        uint256 timestamp
    );

    /**
     * Grant access to a medical record
     * Called by Patient after approving a Doctor's request
     */
    function grantAccess(
        address _doctor,
        string memory _recordHash,
        string memory _encryptedKey
    ) public {
        require(_doctor != address(0), "Invalid doctor address");
        require(bytes(_recordHash).length > 0, "Record hash cannot be empty");
        require(bytes(_encryptedKey).length > 0, "Encrypted key cannot be empty");

        accessKeys[msg.sender][_doctor][_recordHash] = _encryptedKey;
        accessGrantedAt[msg.sender][_doctor][_recordHash] = block.timestamp;

        emit AccessGranted(msg.sender, _doctor, _recordHash, block.timestamp);
    }

    /**
     * Revoke access to a medical record
     * Called by Patient to revoke Doctor's access
     */
    function revokeAccess(address _doctor, string memory _recordHash) public {
        require(_doctor != address(0), "Invalid doctor address");
        require(bytes(_recordHash).length > 0, "Record hash cannot be empty");
        require(
            bytes(accessKeys[msg.sender][_doctor][_recordHash]).length > 0,
            "No access to revoke"
        );

        delete accessKeys[msg.sender][_doctor][_recordHash];
        delete accessGrantedAt[msg.sender][_doctor][_recordHash];

        emit AccessRevoked(msg.sender, _doctor, _recordHash, block.timestamp);
    }

    /**
     * Get encrypted key if Doctor has access to Patient's record
     * Returns empty string if access not granted
     */
    function getEncryptedKey(
        address _patient,
        string memory _recordHash
    ) public view returns (string memory) {
        return accessKeys[_patient][msg.sender][_recordHash];
    }

    /**
     * Check if Doctor has access to Patient's record
     */
    function hasAccess(
        address _patient,
        address _doctor,
        string memory _recordHash
    ) public view returns (bool) {
        return bytes(accessKeys[_patient][_doctor][_recordHash]).length > 0;
    }

    /**
     * Get timestamp of when access was granted
     */
    function getAccessGrantedAt(
        address _patient,
        address _doctor,
        string memory _recordHash
    ) public view returns (uint256) {
        return accessGrantedAt[_patient][_doctor][_recordHash];
    }
}
