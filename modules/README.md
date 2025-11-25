# Modules Structure

This directory contains modular architecture for HID Keyboard Mapper application.

## Module Structure

### 1. `storage.js` - Storage Module
**Responsibility:** Managing localStorage operations
- `saveMappings(mappings)` - Saves mappings
- `loadMappings()` - Loads mappings
- `saveProfiles(profiles)` - Saves profiles
- `loadProfiles()` - Loads profiles
- `clear()` - Clears all data

### 2. `logger.js` - Logger Module
**Responsibility:** Logging and log management
- `log(type, message)` - Logs a message
- `exportLogs()` - Exports logs to file
- `clearLogs()` - Clears all logs
- `setMonitoring(enabled)` - Enables/disables monitoring
- `setShowRawData(enabled)` - Enables/disables raw data display

### 3. `key-codes.js` - Key Codes Module
**Responsibility:** Key code conversions and helper functions
- `browserKeyCodeToHIDUsage(keyCode)` - Converts browser key code to HID usage code
- `getHIDKeyName(keyCode)` - Returns HID key name
- `getModifierName(modifier)` - Returns modifier name
- `getKeyCodeString(keyCode)` - Converts key code to string
- `getKeyString(keyCode)` - Converts key code to key string

### 4. `report-parser.js` - Report Parser Module
**Responsibility:** Parsing input reports
- `parse(data, reportId)` - Parses input report
- `parse64ByteReport(data, reportId)` - Parses 64-byte report
- `parseStandardReport(data, reportId)` - Parses standard HID report
- `parseProfileMappings(data)` - Parses profile mappings
- `extractKeyCodes(data)` - Extracts key codes from report
- `isProfileStart(data)` - Checks if report is profile start signal
- `isProfileData(data)` - Checks if report is profile data
- `isKnobInput(data)` - Checks if report is knob input
- `isVirtualKeyInput(data)` - Checks if report is virtual key input

### 5. `hid-communication.js` - HID Communication Module
**Responsibility:** HID communication with device
- `connect(device)` - Connects to device
- `disconnect()` - Disconnects from device
- `sendOutputReport(reportId, data)` - Sends output report
- `sendFeatureReport(reportId, data)` - Sends feature report
- `tryActivateDevice()` - Attempts to activate device
- `getInputReportIds()` - Returns list of input report IDs

### 6. `key-mapper.js` - Key Mapper Module
**Responsibility:** Key mapping logic
- `addMapping(keyIndex, keyCode, modifier)` - Adds mapping
- `removeMapping(keyIndex)` - Removes mapping
- `getMapping(keyIndex)` - Returns mapping
- `getAllMappings()` - Returns all mappings
- `clearMappings()` - Clears all mappings
- `sendKeyMappingCommand(keyIndex, keyCode, modifier)` - Sends command to keyboard

### 7. `profile-manager.js` - Profile Manager Module
**Responsibility:** Profile management
- `addProfile(index, mappings)` - Adds profile
- `getProfile(index)` - Returns profile
- `getAllProfiles()` - Returns all profiles
- `applyProfile(index)` - Applies profile
- `clearProfiles()` - Clears all profiles
- `isReadingProfile()` - Checks if profile is being loaded

### 8. `ui-controller.js` - UI Controller Module
**Responsibility:** Managing UI elements
- `initialize()` - Initializes UI
- `updateUI()` - Updates UI
- `updateMappingsDisplay()` - Updates mappings display
- `updateVisualKeyboard()` - Updates visual keyboard
- `updateProfilesUI()` - Updates UI for profiles
- `generateStandardKeyboard()` - Generates standard QWERTY keyboard

## Usage

All modules are available as ES6 modules or global objects:

```javascript
// ES6 Module
import { Storage } from './modules/storage.js';
import { Logger } from './modules/logger.js';

// Global (if not ES6 modules)
const storage = new Storage();
const logger = new Logger({ maxLogEntries: 10000 });
logger.initialize('inputLog');
```

## Dependencies

- `logger.js` - Independent
- `storage.js` - Independent
- `key-codes.js` - Independent
- `report-parser.js` - Can use `logger` and `key-codes` (optional)
- `hid-communication.js` - Can use `logger` (optional)
- `key-mapper.js` - Uses `storage`, `key-codes`, `hid-communication`
- `profile-manager.js` - Uses `storage`, `key-codes`, `logger`
- `ui-controller.js` - Uses `key-mapper`, `profile-manager`, `logger`

## Refactoring

Main `keyboard-mapper.js` file should use these modules instead of having everything in one file. This enables:
- **Separation of Concerns** - Each module has clear responsibility
- **Reusability** - Modules can be used in other projects
- **Testability** - Modules can be tested independently
- **Maintainability** - Easier maintenance and extension
