/**
 * Report Parser Module
 * Handles parsing of different types of input reports
 */

class ReportParser {
    constructor(options = {}) {
        this.logger = options.logger || null;
        this.keyCodes = options.keyCodes || null;
    }

    /**
     * Parse input report and return structured data
     * @param {DataView} data - Input report data
     * @param {number} reportId - Report ID
     * @returns {Object} Parsed report data
     */
    parse(data, reportId = null) {
        if (data.byteLength < 1) {
            return { type: 'empty', data: null };
        }

        if (data.byteLength === 64) {
            return this.parse64ByteReport(data, reportId);
        } else {
            return this.parseStandardReport(data, reportId);
        }
    }

    /**
     * Parse 64-byte custom report structure
     * @param {DataView} data - Input report data
     * @param {number} reportId - Report ID
     * @returns {Object} Parsed report data
     */
    parse64ByteReport(data, reportId) {
        const byte0 = data.getUint8(0);
        const byte1 = data.getUint8(1);
        const byte2 = data.getUint8(2);
        const byte8 = data.getUint8(8);
        const byte9 = data.getUint8(9);
        const byte10 = data.byteLength > 10 ? data.getUint8(10) : 0;

        // Check for profile loading signal
        if (byte0 === 0xAA && byte1 === 0xFB && byte2 === 0x01) {
            return {
                type: 'profile_start',
                data: { signal: '0xFB' }
            };
        }

        // Check for profile data structure
        if (byte0 === 0xAA && byte1 === 0x07 && byte2 === 0x3A && byte8 === 0x20) {
            const mappings = this.parseProfileMappings(data);
            return {
                type: 'profile_data',
                data: { mappings }
            };
        }

        // Check for knob input
        const isKnobInput = (byte1 === 0xFA && byte2 === 0x0A) || 
                           (byte1 === 0xFA && byte2 === 0x0A && byte9 >= 0x00 && byte9 <= 0x05);
        
        if (isKnobInput) {
            return {
                type: 'knob',
                data: { status: byte9 }
            };
        }

        // Check for virtual keyboard input
        if (byte0 === 0xAA && byte1 === 0x10 && byte2 === 0x01 && byte8 === 0x20) {
            const modifier = byte9;
            if (byte10 >= 0x04 && byte10 <= 0xE7) {
                return {
                    type: 'virtual_key',
                    data: {
                        keyCode: byte10,
                        modifier: modifier
                    }
                };
            }
        }

        // Try to extract key codes from the report
        const keyCodes = this.extractKeyCodes(data);
        return {
            type: 'key_codes',
            data: {
                keyCodes,
                modifier: byte0
            }
        };
    }

    /**
     * Parse standard HID keyboard report
     * @param {DataView} data - Input report data
     * @param {number} reportId - Report ID
     * @returns {Object} Parsed report data
     */
    parseStandardReport(data, reportId) {
        const modifier = data.byteLength > 0 ? data.getUint8(0) : 0;
        const keyCodes = [];

        if (data.byteLength >= 2) {
            for (let i = 2; i < data.byteLength; i++) {
                const keyCode = data.getUint8(i);
                if (keyCode !== 0 && keyCode !== 1) {
                    keyCodes.push(keyCode);
                }
            }
        }

        // If no key codes found, try reading all bytes
        if (keyCodes.length === 0 && data.byteLength > 1) {
            for (let i = 1; i < data.byteLength; i++) {
                const keyCode = data.getUint8(i);
                if (keyCode >= 0x04 && keyCode <= 0xE7) {
                    keyCodes.push(keyCode);
                }
            }
        }

        return {
            type: 'key_codes',
            data: {
                keyCodes,
                modifier
            }
        };
    }

    /**
     * Parse profile mappings from report data
     * @param {DataView} data - Input report data
     * @returns {Array} Array of mappings {keyIndex, modifier, keyCode}
     */
    parseProfileMappings(data) {
        const mappings = [];
        let i = 8; // Start after 0xAA, 0x07, 0x3A
        let mappingIndex = 0;

        while (i < data.byteLength - 3 && mappingIndex < 16) {
            if (data.getUint8(i) === 0x20) {
                const modifier = data.getUint8(i + 1);
                const keyCode = data.getUint8(i + 2);
                const nextByte = data.getUint8(i + 3);

                if (keyCode >= 0x04 && keyCode <= 0xE7) {
                    mappings.push({
                        keyIndex: mappingIndex,
                        modifier: modifier,
                        keyCode: keyCode
                    });
                    mappingIndex++;
                }

                i += 4; // Skip 0x20, modifier, keyCode, 0x00
            } else {
                i++;
            }
        }

        return mappings;
    }

    /**
     * Extract key codes from report data
     * @param {DataView} data - Input report data
     * @returns {Array} Array of key codes
     */
    extractKeyCodes(data) {
        const keyCodes = [];
        const specialCodes = new Set([0xFA, 0xFF, 0x00, 0x01, 0xAA]);

        for (let i = 1; i < data.byteLength; i++) {
            const keyCode = data.getUint8(i);
            if (keyCode >= 0x04 && keyCode <= 0xE7 && !specialCodes.has(keyCode)) {
                if (!keyCodes.includes(keyCode)) {
                    keyCodes.push(keyCode);
                }
            }
        }

        return keyCodes;
    }

    /**
     * Check if report is a profile start signal
     * @param {DataView} data - Input report data
     * @returns {boolean}
     */
    isProfileStart(data) {
        if (data.byteLength < 3) return false;
        const byte0 = data.getUint8(0);
        const byte1 = data.getUint8(1);
        const byte2 = data.getUint8(2);
        return byte0 === 0xAA && byte1 === 0xFB && byte2 === 0x01;
    }

    /**
     * Check if report is a profile data report
     * @param {DataView} data - Input report data
     * @returns {boolean}
     */
    isProfileData(data) {
        if (data.byteLength < 9) return false;
        const byte0 = data.getUint8(0);
        const byte1 = data.getUint8(1);
        const byte2 = data.getUint8(2);
        const byte8 = data.getUint8(8);
        return byte0 === 0xAA && byte1 === 0x07 && byte2 === 0x3A && byte8 === 0x20;
    }

    /**
     * Check if report is a knob input
     * @param {DataView} data - Input report data
     * @returns {boolean}
     */
    isKnobInput(data) {
        if (data.byteLength < 10) return false;
        const byte1 = data.getUint8(1);
        const byte2 = data.getUint8(2);
        const byte9 = data.getUint8(9);
        return (byte1 === 0xFA && byte2 === 0x0A) || 
               (byte1 === 0xFA && byte2 === 0x0A && byte9 >= 0x00 && byte9 <= 0x05);
    }

    /**
     * Check if report is a virtual keyboard input
     * @param {DataView} data - Input report data
     * @returns {boolean}
     */
    isVirtualKeyInput(data) {
        if (data.byteLength < 11) return false;
        const byte0 = data.getUint8(0);
        const byte1 = data.getUint8(1);
        const byte2 = data.getUint8(2);
        const byte8 = data.getUint8(8);
        return byte0 === 0xAA && byte1 === 0x10 && byte2 === 0x01 && byte8 === 0x20;
    }
}

// Export as ES6 module or global
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ReportParser;
} else {
    window.ReportParser = ReportParser;
}

