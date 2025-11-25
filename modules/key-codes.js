/**
 * Key Codes Module
 * Handles key code conversions and helper functions
 */

class KeyCodes {
    /**
     * Convert browser key code to HID usage code
     * @param {number} keyCode - Browser key code
     * @returns {number} HID usage code
     */
    static browserKeyCodeToHIDUsage(keyCode) {
        const keyCodeMap = {
            65: 4,   // A
            66: 5,   // B
            67: 6,   // C
            68: 7,   // D
            69: 8,   // E
            70: 9,   // F
            71: 10,  // G
            72: 11,  // H
            73: 12,  // I
            74: 13,  // J
            75: 14,  // K
            76: 15,  // L
            77: 16,  // M
            78: 17,  // N
            79: 18,  // O
            80: 19,  // P
            81: 20,  // Q
            82: 21,  // R
            83: 22,  // S
            84: 23,  // T
            85: 24,  // U
            86: 25,  // V
            87: 26,  // W
            88: 27,  // X
            89: 28,  // Y
            90: 29,  // Z
            48: 30,  // 0
            49: 30,  // 1
            50: 31,  // 2
            51: 32,  // 3
            52: 33,  // 4
            53: 34,  // 5
            54: 35,  // 6
            55: 36,  // 7
            56: 37,  // 8
            57: 38,  // 9
            32: 44,  // Space
            13: 40,  // Enter
            8: 42,   // Backspace
            9: 43,   // Tab
            27: 41,  // Escape
        };
        
        return keyCodeMap[keyCode] || keyCode;
    }

    /**
     * Get HID key name from key code
     * Based on HID Usage Tables for Keyboard/Keypad Page (0x07)
     * @param {number} keyCode - HID key code
     * @returns {string} Key name
     */
    static getHIDKeyName(keyCode) {
        const hidKeyNames = {
            0x04: 'A', 0x05: 'B', 0x06: 'C', 0x07: 'D', 0x08: 'E', 0x09: 'F',
            0x0A: 'G', 0x0B: 'H', 0x0C: 'I', 0x0D: 'J', 0x0E: 'K', 0x0F: 'L',
            0x10: 'M', 0x11: 'N', 0x12: 'O', 0x13: 'P', 0x14: 'Q', 0x15: 'R',
            0x16: 'S', 0x17: 'T', 0x18: 'U', 0x19: 'V', 0x1A: 'W', 0x1B: 'X',
            0x1C: 'Y', 0x1D: 'Z',
            0x1E: '1', 0x1F: '2', 0x20: '3', 0x21: '4', 0x22: '5',
            0x23: '6', 0x24: '7', 0x25: '8', 0x26: '9', 0x27: '0',
            0x28: 'Enter', 0x29: 'Escape', 0x2A: 'Backspace', 0x2B: 'Tab',
            0x2C: 'Space', 0x2D: '-', 0x2E: '=', 0x2F: '[', 0x30: ']',
            0x31: '\\', 0x33: ';', 0x34: "'", 0x35: '`',
            0x36: ',', 0x37: '.', 0x38: '/',
            0x39: 'CapsLock',
            0x3A: 'F1', 0x3B: 'F2', 0x3C: 'F3', 0x3D: 'F4', 0x3E: 'F5', 0x3F: 'F6',
            0x40: 'F7', 0x41: 'F8', 0x42: 'F9', 0x43: 'F10', 0x44: 'F11', 0x45: 'F12',
            0x4A: 'PrintScreen', 0x4B: 'ScrollLock', 0x4C: 'Pause',
            0x4F: 'Right', 0x50: 'Left', 0x51: 'Down', 0x52: 'Up',
            0x53: 'NumLock', 0x54: 'Numpad/', 0x55: 'Numpad*', 0x56: 'Numpad-',
            0x57: 'Numpad+', 0x58: 'NumpadEnter', 0x59: 'Numpad1', 0x5A: 'Numpad2',
            0x5B: 'Numpad3', 0x5C: 'Numpad4', 0x5D: 'Numpad5', 0x5E: 'Numpad6',
            0x5F: 'Numpad7', 0x60: 'Numpad8', 0x61: 'Numpad9', 0x62: 'Numpad0',
            0x63: 'Numpad.', 0x64: 'Numpad\\',
            0xE0: 'LeftControl', 0xE1: 'LeftShift', 0xE2: 'LeftAlt', 0xE3: 'LeftGUI',
            0xE4: 'RightControl', 0xE5: 'RightShift', 0xE6: 'RightAlt', 0xE7: 'RightGUI'
        };
        
        return hidKeyNames[keyCode] || `Unknown(${keyCode})`;
    }

    /**
     * Get modifier name from modifier byte
     * @param {number} modifier - Modifier byte (bit flags)
     * @returns {string|null} Modifier name(s) or null if no modifiers
     */
    static getModifierName(modifier) {
        if (modifier === 0x00) {
            return null;
        }
        
        const parts = [];
        if (modifier & 0x01) parts.push('Ctrl');
        if (modifier & 0x02) parts.push('Shift');
        if (modifier & 0x04) parts.push('Alt');
        if (modifier & 0x08) parts.push('Win');
        
        // If no known modifiers, return hex value
        if (parts.length === 0) {
            return `0x${modifier.toString(16).toUpperCase()}`;
        }
        
        return parts.join('+');
    }

    /**
     * Convert key code to string (helper function)
     * @param {number} keyCode - Browser key code
     * @returns {string} Key name
     */
    static getKeyCodeString(keyCode) {
        const keyCodeMap = {
            8: 'Backspace',
            9: 'Tab',
            13: 'Enter',
            16: 'Shift',
            17: 'Control',
            18: 'Alt',
            27: 'Escape',
            32: 'Space',
            37: 'ArrowLeft',
            38: 'ArrowUp',
            39: 'ArrowRight',
            40: 'ArrowDown'
        };
        return keyCodeMap[keyCode] || `Key${keyCode}`;
    }

    /**
     * Convert key code to key string (helper function)
     * @param {number} keyCode - Browser key code
     * @returns {string} Key string
     */
    static getKeyString(keyCode) {
        const keyStringMap = {
            8: 'Backspace',
            9: 'Tab',
            13: 'Enter',
            16: 'Shift',
            17: 'Control',
            18: 'Alt',
            27: 'Escape',
            32: ' ',
            37: 'ArrowLeft',
            38: 'ArrowUp',
            39: 'ArrowRight',
            40: 'ArrowDown'
        };
        return keyStringMap[keyCode] || String.fromCharCode(keyCode);
    }
}

// Export as ES6 module or global
if (typeof module !== 'undefined' && module.exports) {
    module.exports = KeyCodes;
} else {
    window.KeyCodes = KeyCodes;
}

