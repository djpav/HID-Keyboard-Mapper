/**
 * HID Keyboard Mapper
 * JavaScript Developer Implementation
 * 
 * This module enables:
 * - Connection to HID keyboard via WebHID API
 * - Reading input reports from HID keyboard
 * - Mapping keys from HID keyboard to standard keys
 * - Monitoring and displaying all inputs
 */

class HIDKeyboardMapper {
    constructor() {
        this.device = null;
        this.mappings = new Map(); // Mapping: HID key code -> Standard key code
        this.isMonitoring = true;
        this.showRawData = true;
        this.capturingSourceKey = false;
        this.capturingTargetKey = false;
        this.lastHIDKeyCode = null;
        this.lastStandardKeyCode = null;
        this.pollingInterval = null;
        this.inputReportCount = 0;
        this.selectedKeyIndex = null; // Index of selected key (0-15 for 4x4 grid)
        this.selectedKnobIndex = null; // Index of selected knob (0-2)
        this.keyboardLayout = null; // Layout configuration (4x4 grid + 3 knobs)
        this.isMappingMode = false; // Whether in mapping mode (waiting for click on standard keyboard)
        this.standardKeyboardKeys = []; // List of keys on standard keyboard
        this.logEntries = []; // Buffer for all log entries (for export)
        this.maxLogEntries = 10000; // Maximum number of log entries (10k)
        this.isReadingKeyboardState = false; // Whether currently reading keyboard state
        this.keyboardStateMap = new Map(); // Mapping: key_index -> key_code (for automatic mapping)
        this.isReadingProfile = false; // Whether currently loading profile
        this.profileKeyMappings = []; // List of mappings from profile (key_index -> {modifier, keyCode})
        this.currentProfileKeyIndex = 0; // Current key index being mapped from profile
        this.profileReportCount = 0; // Number of reports received for current profile
        this.profileTimeout = null; // Timeout for finishing profile loading
        this.profiles = new Map(); // Mapping: profile_index (0-5) -> {mappings: Map<keyIndex, {modifier, keyCode}>, loaded: boolean}
        this.currentProfileIndex = 0; // Currently active profile (0-5)
        this.isReadingInitialState = false; // Whether reading initial keyboard state
        this.initialStateTimeout = null; // Timeout for finishing initial state reading
        
        this.initializeUI();
        this.loadMappings();
        this.updateProfilesUI(); // Initialize UI for profiles
    }

    /**
     * Initialize UI event listeners
     */
    initializeUI() {
        // Connection/Disconnection
        document.getElementById('connectBtn').addEventListener('click', () => this.connectDevice());
        document.getElementById('disconnectBtn').addEventListener('click', () => this.disconnectDevice());
        document.getElementById('testConnectionBtn').addEventListener('click', () => this.testConnection());
        document.getElementById('sendOutputReportBtn').addEventListener('click', () => this.sendCustomOutputReport());

        // Mapping
        document.getElementById('addMappingBtn').addEventListener('click', () => this.addMapping());
        document.getElementById('sourceKey').addEventListener('focus', () => this.startCapturingSourceKey());
        document.getElementById('targetKey').addEventListener('focus', () => this.startCapturingTargetKey());

        // Monitoring
        document.getElementById('enableMonitoring').addEventListener('change', (e) => {
            this.isMonitoring = e.target.checked;
        });
        document.getElementById('showRawData').addEventListener('change', (e) => {
            this.showRawData = e.target.checked;
        });
        
        // Export and clear logs
        document.getElementById('exportLogsBtn').addEventListener('click', () => this.exportLogs());
        document.getElementById('clearLogsBtn').addEventListener('click', () => this.clearLogs());
        
        // Global keyboard listener for standard keys
        document.addEventListener('keydown', (e) => this.handleStandardKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleStandardKeyUp(e));
        
        // Generate standard QWERTY keyboard
        this.generateStandardKeyboard();
        
        // Set up event listeners for visual keys (4x4 grid + 3 knobs)
        this.setupVisualKeyboardListeners();
    }
    
    /**
     * Set up event listeners for visual keys (4x4 grid + 3 knobs)
     * Allows user to click on a specific key/knob and then click on a key on the standard keyboard
     */
    setupVisualKeyboardListeners() {
        // Set up event listeners for 4x4 grid keys
        for (let i = 0; i < 16; i++) {
            const keyElement = document.getElementById(`key-${i}`);
            if (keyElement) {
                keyElement.addEventListener('click', () => {
                    // Deselect all keys and knobs
                    this.deselectAllKeys();
                    
                    // Select this key
                    this.selectedKeyIndex = i;
                    this.selectedKnobIndex = null;
                    keyElement.style.border = '3px solid #007bff';
                    keyElement.style.background = '#e7f3ff';
                    
                    // Set source key
                    this.lastHIDKeyCode = i; // Using index as HID key code for now
                    this.updateSourceKeyDisplay(i);
                    
                    // Activate mapping mode - waiting for click on standard keyboard
                    this.isMappingMode = true;
                    this.logInput('System', `Key ${i} selected. Click on a key on the standard keyboard below to map it.`);
                });
            }
        }
        
        // Set up event listeners for 3 knobs
        for (let i = 0; i < 3; i++) {
            const knobElement = document.getElementById(`knob-${i}`);
            if (knobElement) {
                knobElement.addEventListener('click', () => {
                    // Deselect all keys and knobs
                    this.deselectAllKeys();
                    
                    // Select this knob
                    this.selectedKnobIndex = i;
                    this.selectedKeyIndex = null;
                    knobElement.style.border = '3px solid #007bff';
                    knobElement.style.background = '#e7f3ff';
                    
                    // Set source key (using negative values for knobs: -1, -2, -3)
                    this.lastHIDKeyCode = -(i + 1);
                    this.updateSourceKeyDisplay(-(i + 1));
                    
                    // Activate mapping mode - waiting for click on standard keyboard
                    this.isMappingMode = true;
                    this.logInput('System', `Knob ${i + 1} selected. Click on a key on the standard keyboard below to map it.`);
                });
            }
        }
    }
    
    /**
     * Deselect all keys and knobs
     */
    deselectAllKeys() {
        // Deselect all keys
        for (let i = 0; i < 16; i++) {
            const keyElement = document.getElementById(`key-${i}`);
            if (keyElement) {
                keyElement.style.border = '2px solid #ddd';
                keyElement.style.background = '#fff';
            }
        }
        
        // Deselect all knobs
        for (let i = 0; i < 3; i++) {
            const knobElement = document.getElementById(`knob-${i}`);
            if (knobElement) {
                knobElement.style.border = '2px solid #ddd';
                knobElement.style.background = '#fff';
            }
        }
    }
    
    /**
     * Generate standard QWERTY keyboard for key selection
     * According to analysis of sdcx-tech.com, they use a list of possible keys from categories (Basic, Media, Mouse, Shortcut, Custom, Macro)
     */
    generateStandardKeyboard() {
        const container = document.getElementById('standardKeyboardContainer');
        if (!container) return;
        
        // Basic keys - according to HID Usage Tables
        const basicKeys = [
            // Function keys
            { name: 'Esc', code: 41, keyCode: 27 },
            { name: 'F1', code: 58, keyCode: 112 },
            { name: 'F2', code: 59, keyCode: 113 },
            { name: 'F3', code: 60, keyCode: 114 },
            { name: 'F4', code: 61, keyCode: 115 },
            { name: 'F5', code: 62, keyCode: 116 },
            { name: 'F6', code: 63, keyCode: 117 },
            { name: 'F7', code: 64, keyCode: 118 },
            { name: 'F8', code: 65, keyCode: 119 },
            { name: 'F9', code: 66, keyCode: 120 },
            { name: 'F10', code: 67, keyCode: 121 },
            { name: 'F11', code: 68, keyCode: 122 },
            { name: 'F12', code: 69, keyCode: 123 },
            
            // Brojevi
            { name: '1', code: 30, keyCode: 49 },
            { name: '2', code: 31, keyCode: 50 },
            { name: '3', code: 32, keyCode: 51 },
            { name: '4', code: 33, keyCode: 52 },
            { name: '5', code: 34, keyCode: 53 },
            { name: '6', code: 35, keyCode: 54 },
            { name: '7', code: 36, keyCode: 55 },
            { name: '8', code: 37, keyCode: 56 },
            { name: '9', code: 38, keyCode: 57 },
            { name: '0', code: 39, keyCode: 48 },
            
            // Slova
            { name: 'Q', code: 20, keyCode: 81 },
            { name: 'W', code: 26, keyCode: 87 },
            { name: 'E', code: 8, keyCode: 69 },
            { name: 'R', code: 21, keyCode: 82 },
            { name: 'T', code: 23, keyCode: 84 },
            { name: 'Y', code: 28, keyCode: 89 },
            { name: 'U', code: 24, keyCode: 85 },
            { name: 'I', code: 12, keyCode: 73 },
            { name: 'O', code: 18, keyCode: 79 },
            { name: 'P', code: 19, keyCode: 80 },
            { name: 'A', code: 4, keyCode: 65 },
            { name: 'S', code: 22, keyCode: 83 },
            { name: 'D', code: 7, keyCode: 68 },
            { name: 'F', code: 9, keyCode: 70 },
            { name: 'G', code: 10, keyCode: 71 },
            { name: 'H', code: 11, keyCode: 72 },
            { name: 'J', code: 13, keyCode: 74 },
            { name: 'K', code: 14, keyCode: 75 },
            { name: 'L', code: 15, keyCode: 76 },
            { name: 'Z', code: 29, keyCode: 90 },
            { name: 'X', code: 27, keyCode: 88 },
            { name: 'C', code: 6, keyCode: 67 },
            { name: 'V', code: 25, keyCode: 86 },
            { name: 'B', code: 5, keyCode: 66 },
            { name: 'N', code: 17, keyCode: 78 },
            { name: 'M', code: 16, keyCode: 77 },
            
            // Special keys
            { name: 'Space', code: 44, keyCode: 32 },
            { name: 'Enter', code: 40, keyCode: 13 },
            { name: 'Backspace', code: 42, keyCode: 8 },
            { name: 'Tab', code: 43, keyCode: 9 },
            { name: 'Ctrl', code: 1, keyCode: 17 },
            { name: 'Shift', code: 2, keyCode: 16 },
            { name: 'Alt', code: 4, keyCode: 18 },
        ];
        
        this.standardKeyboardKeys = basicKeys;
        
        // Group keys into rows for better display
        const rows = [
            basicKeys.filter(k => ['Esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'].includes(k.name)),
            basicKeys.filter(k => ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].includes(k.name)),
            basicKeys.filter(k => ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'].includes(k.name)),
            basicKeys.filter(k => ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'].includes(k.name)),
            basicKeys.filter(k => ['Z', 'X', 'C', 'V', 'B', 'N', 'M'].includes(k.name)),
            basicKeys.filter(k => ['Space', 'Enter', 'Backspace', 'Tab', 'Ctrl', 'Shift', 'Alt'].includes(k.name)),
        ];
        
        rows.forEach((row, rowIndex) => {
            const rowDiv = document.createElement('div');
            rowDiv.style.display = 'flex';
            rowDiv.style.gap = '5px';
            rowDiv.style.justifyContent = 'center';
            rowDiv.style.flexWrap = 'wrap';
            rowDiv.style.marginBottom = '5px';
            
            row.forEach(key => {
                const keyButton = document.createElement('button');
                keyButton.textContent = key.name;
                keyButton.className = 'standard-key-button';
                keyButton.dataset.hidCode = key.code;
                keyButton.dataset.keyCode = key.keyCode;
                keyButton.style.cssText = `
                    padding: 10px 15px;
                    background: #fff;
                    border: 2px solid #ddd;
                    border-radius: 5px;
                    cursor: pointer;
                    font-weight: bold;
                    transition: all 0.2s;
                    min-width: 50px;
                `;
                
                keyButton.addEventListener('click', () => {
                    // Check if a key in 4x4 grid or knob is selected
                    if (this.selectedKeyIndex !== null || this.selectedKnobIndex !== null) {
                        // Map the key
                        const hidKeyIndex = this.selectedKeyIndex !== null ? this.selectedKeyIndex : -(this.selectedKnobIndex + 1);
                        this.lastHIDKeyCode = hidKeyIndex;
                        this.lastStandardKeyCode = key.code; // Using HID usage code directly
                        this.updateSourceKeyDisplay(hidKeyIndex);
                        this.updateTargetKeyDisplay(key.code, key.name, key.keyCode);
                        
                        // Automatically add mapping
                        this.addMapping();
                        
                        // Reset mapping mode
                        this.isMappingMode = false;
                        this.deselectAllKeys();
                        this.selectedKeyIndex = null;
                        this.selectedKnobIndex = null;
                        
                        this.logInput('System', `✅ Mapping added: Key ${hidKeyIndex} → ${key.name} (HID Code: ${key.code})`);
                    }
                });
                
                keyButton.addEventListener('mouseenter', () => {
                    if (this.isMappingMode) {
                        keyButton.style.background = '#e7f3ff';
                        keyButton.style.borderColor = '#007bff';
                    }
                });
                
                keyButton.addEventListener('mouseleave', () => {
                    if (this.isMappingMode) {
                        keyButton.style.background = '#fff';
                        keyButton.style.borderColor = '#ddd';
                    }
                });
                
                rowDiv.appendChild(keyButton);
            });
            
            container.appendChild(rowDiv);
        });
    }

    /**
     * Connect to HID keyboard
     */
    async connectDevice() {
        try {
            // Check if browser supports WebHID API
            if (!navigator.hid) {
                throw new Error('WebHID API is not supported in this browser. Use Chrome/Edge 89+ or Opera 76+.');
            }

            // Search for HID devices - filter for keyboards
            // According to analysis of sdcx-tech.com site, they use custom usagePage (65280 = 0xFF00) and usage 2
            const filters = [
                {
                    usagePage: 0xFF00, // 65280 - Custom usage page (as on sdcx-tech.com)
                    usage: 0x02        // Usage 2
                },
                {
                    usagePage: 0x01, // Generic Desktop Controls (standard keyboard)
                    usage: 0x06      // Keyboard
                }
            ];

            const devices = await navigator.hid.requestDevice({ filters });
            
            if (devices.length === 0) {
                alert('No HID device selected.');
                return;
            }

            this.device = devices[0];
            await this.device.open();

            // Display device and input report information
            this.logDeviceInfo();

            // Set event listener for input reports BEFORE activation
            // Some devices may send input reports immediately after connection
            this.device.addEventListener('inputreport', (event) => {
                this.inputReportCount++;
                console.log('🔵 Input report event received!', {
                    reportId: event.reportId,
                    dataLength: event.data.byteLength,
                    count: this.inputReportCount
                });
                this.logInput('System', `🔵 Input report event received! ID=${event.reportId || 'N/A'}, Size=${event.data.byteLength} bytes, Count=${this.inputReportCount}`);
                this.handleInputReport(event);
            });
            
            // Additional debugging - check if event listener works
            console.log('✅ Event listener set for inputreport');
            this.logInput('System', '✅ Event listener set for inputreport');
            
            // Check if event listener can be called
            // This is just a test - it won't be called for real, but we can check if it's set
            if (this.device.addEventListener) {
                this.logInput('System', '✅ addEventListener method exists on device');
            } else {
                this.logInput('System', '❌ addEventListener method does NOT exist on device!');
            }

            // Try to activate device by sending output report with ID 0
            // Some devices (like SDStdKeyboard) require output report with ID 0 to activate input reports
            await this.tryActivateDevice();

            // Try to request input reports with all known report IDs
            // Some devices don't send input reports automatically
            try {
                const reportIds = this.getInputReportIds();
                if (reportIds.length > 0) {
                    this.logInput('System', `Known Input Report IDs: [${reportIds.join(', ')}]`);
                    this.logInput('System', '💡 Event listener is active. Press keys on HID keyboard...');
                    
                    // Try to request input reports explicitly (if possible)
                    // Note: WebHID API does not allow explicit requesting of input reports,
                    // but we can check if event listener works
                    this.logInput('System', '🔍 Checking if input reports are coming...');
                    
                    // Add test message after 2 seconds
                    setTimeout(() => {
                        if (this.inputReportCount === 0) {
                            this.logInput('System', '⚠️ No input reports yet. Press keys on HID keyboard.');
                            this.logInput('System', '💡 If you don\'t see input reports, the device may require a special command or activation.');
                        } else {
                            this.logInput('System', `✅ Received ${this.inputReportCount} input reports!`);
                        }
                    }, 2000);
                }
            } catch (error) {
                console.warn('Nije moguće dobiti report ID-jeve:', error);
            }

            // Set event listener for disconnection
            navigator.hid.addEventListener('disconnect', (event) => {
                if (event.device === this.device) {
                    this.handleDisconnect();
                }
            });

            this.updateUI();
            this.logInput('System', `Connected to: ${this.device.productName || 'Unknown device'}`);
            
            // Reset profiles on connection
            this.profiles.clear();
            this.currentProfileIndex = 0;
            this.isReadingInitialState = true; // Set flag to read initial state
            this.updateProfilesUI();
            
            // Set timeout for automatic application of first profile when loaded
            // If first profile loads within next 10 seconds, it will be automatically applied
            this.autoApplyFirstProfileTimeout = setTimeout(() => {
                const firstProfile = this.profiles.get(0);
                if (firstProfile && firstProfile.loaded && this.currentProfileIndex === 0) {
                    // First profile is loaded, but may not be applied - apply it
                    if (this.mappings.size === 0 || !this.isReadingInitialState) {
                        this.logInput('System', '🔄 Automatically applying first profile...');
                        this.applyProfileMappings(0);
                    }
                }
            }, 10000); // 10 second timeout
            
            // According to analysis of sdcx-tech.com, they automatically read all input reports on loading
            // and map them to keys. Add option for automatic keyboard state reading.
            this.logInput('System', '💡 Keyboard is connected. Waiting for input reports from keys...');
            this.logInput('System', '💡 When loading profiles on the original site, all profiles will be automatically parsed and displayed.');
            this.logInput('System', '💡 When you click on keys on the virtual keyboard (sdcx-tech.com), they will automatically be mapped to keys in the 4x4 grid.');
            
            // Try to automatically load first profile by waiting for input report to arrive
            // Original site automatically receives first profile on connection
            this.logInput('System', '🔄 Waiting for automatic loading of first profile...');
            
            // Set timeout for automatic state reading (if input reports don't appear)
            setTimeout(() => {
                if (this.inputReportCount === 0) {
                    this.logInput('System', '⚠️ No input reports yet. Try clicking keys on the virtual keyboard.');
                }
            }, 3000);

        } catch (error) {
            console.error('Connection error:', error);
            alert(`Connection error: ${error.message}`);
        }
    }

    /**
     * Disconnect from HID device
     */
    async disconnectDevice() {
        if (this.device && this.device.opened) {
            try {
                // Zaustavi polling ako postoji
                if (this.pollingInterval) {
                    clearInterval(this.pollingInterval);
                    this.pollingInterval = null;
                }
                
                // Očisti timeout za automatsko primenjivanje prvog profila
                if (this.autoApplyFirstProfileTimeout) {
                    clearTimeout(this.autoApplyFirstProfileTimeout);
                    this.autoApplyFirstProfileTimeout = null;
                }
                
                await this.device.close();
                this.device = null;
                this.inputReportCount = 0;
                this.updateUI();
                this.logInput('System', 'Disconnected from HID device');
            } catch (error) {
                console.error('Disconnection error:', error);
            }
        }
    }

    /**
     * Automatska diskonekcija kada se uređaj diskonektuje
     */
    handleDisconnect() {
        this.device = null;
        this.inputReportCount = 0;
        this.updateUI();
        this.logInput('System', 'HID device disconnected');
        alert('HID uređaj je diskonektovan!');
    }

    /**
     * Pošalji custom output report
     */
    async sendCustomOutputReport() {
        if (!this.device || !this.device.opened) {
            alert('Device is not connected!');
            return;
        }

        try {
            const reportId = parseInt(document.getElementById('outputReportId').value);
            const dataHex = document.getElementById('outputReportData').value.trim();
            
            if (isNaN(reportId)) {
                alert('Nevažeći Report ID!');
                return;
            }

            let data;
            if (dataHex) {
                // Parsiraj hex string (npr: "00 01" ili "0001")
                const hexBytes = dataHex.replace(/\s+/g, '').match(/.{1,2}/g) || [];
                data = new Uint8Array(hexBytes.map(byte => parseInt(byte, 16)));
            } else {
                data = new Uint8Array([0x00]);
            }

            await this.device.sendReport(reportId, data);
            this.logInput('System', `✅ Sent custom output report: ID=${reportId}, Data=[${Array.from(data).map(b => '0x' + b.toString(16).padStart(2, '0').toUpperCase()).join(', ')}]`);
        } catch (error) {
            this.logInput('System', `❌ Error sending output report: ${error.message}`);
            console.error('Error sending output report:', error);
            alert(`Error: ${error.message}`);
        }
    }

    /**
     * Test konekcije - proveri da li event listener radi
     */
    testConnection() {
        if (!this.device || !this.device.opened) {
            alert('Device is not connected!');
            return;
        }

        this.logInput('System', '🧪 Testing connection...');
        this.logInput('System', `📊 Currently received input reports: ${this.inputReportCount}`);
        this.logInput('System', `📋 Device status: ${this.device.opened ? 'Open' : 'Closed'}`);
        this.logInput('System', `📋 Collections: ${this.device.collections.length}`);
        
        const reportIds = this.getInputReportIds();
        this.logInput('System', `📋 Input Report IDs: [${reportIds.join(', ')}]`);
        
        this.logInput('System', '💡 Press keys on HID keyboard now. If you see "📥 Received Input Report" messages, event listener is working!');
        
        // Reset counter for test
        const previousCount = this.inputReportCount;
        setTimeout(() => {
            const newCount = this.inputReportCount;
            if (newCount > previousCount) {
                this.logInput('System', `✅ Test successful! Received ${newCount - previousCount} new input reports!`);
            } else {
                this.logInput('System', '⚠️ Test: No new input reports. Device may not send input reports automatically.');
                this.logInput('System', '💡 Try pressing keys on HID keyboard while test is running.');
            }
        }, 5000);
    }

    /**
     * Process input report from HID device
     * HID keyboards send input reports with key scan codes
     */
    handleInputReport(event) {
        // Explicitly log that handleInputReport was called
        console.log('🟢 handleInputReport called!', event);
        
        const { data, device, reportId } = event;
        
        // Log that input report was received (only first time or every 10th for debugging)
        if (this.inputReportCount === 1 || this.inputReportCount % 10 === 0) {
            this.logInput('System', `📥 Received ${this.inputReportCount} input reports! Last: ID=${reportId || 'N/A'}, Size=${data.byteLength} bytes`);
        } else if (this.inputReportCount <= 5) {
            // Always show first 5 input reports
            this.logInput('System', `📥 Input Report #${this.inputReportCount}: ID=${reportId || 'N/A'}, Size=${data.byteLength} bytes`);
        }
        
        // Always log first 3 bytes for each input report to see structure
        if (this.inputReportCount <= 20) {
            const byte0 = data.byteLength > 0 ? data.getUint8(0) : 0;
            const byte1 = data.byteLength > 1 ? data.getUint8(1) : 0;
            const byte2 = data.byteLength > 2 ? data.getUint8(2) : 0;
            this.logInput('System', `🔍 Input Report #${this.inputReportCount}: ID=${reportId || 'N/A'}, Bytes[0-2]=[0x${byte0.toString(16).padStart(2, '0').toUpperCase()}, 0x${byte1.toString(16).padStart(2, '0').toUpperCase()}, 0x${byte2.toString(16).padStart(2, '0').toUpperCase()}]`);
        }
        
        // Always log first 3 bytes for each input report to see structure
        if (this.inputReportCount <= 20) {
            const byte0 = data.byteLength > 0 ? data.getUint8(0) : 0;
            const byte1 = data.byteLength > 1 ? data.getUint8(1) : 0;
            const byte2 = data.byteLength > 2 ? data.getUint8(2) : 0;
            this.logInput('System', `🔍 Input Report #${this.inputReportCount}: ID=${reportId || 'N/A'}, Bytes[0-2]=[0x${byte0.toString(16).padStart(2, '0').toUpperCase()}, 0x${byte1.toString(16).padStart(2, '0').toUpperCase()}, 0x${byte2.toString(16).padStart(2, '0').toUpperCase()}]`);
        }
        
        // Log raw data for debugging
        const rawBytes = [];
        for (let i = 0; i < data.byteLength; i++) {
            rawBytes.push(data.getUint8(i));
        }
        
        // Display raw data in log for debugging (if enabled)
        if (this.showRawData) {
            const hexString = rawBytes.map(b => '0x' + b.toString(16).padStart(2, '0').toUpperCase()).join(', ');
            this.logInput('Raw', `Report ID: ${reportId || 'N/A'}, Bytes [${data.byteLength}]: [${hexString}]`);
        }
        
        if (data.byteLength < 1) {
            this.logInput('HID', '⚠️ Empty input report!');
            return;
        }

        // Different HID keyboards can have different structures
        // According to log, this keyboard has 64-byte structure with key codes at different positions
        
        let modifierKeys = data.getUint8(0);
        const keyCodes = [];
        
        // Detect structure based on size
        if (data.byteLength === 64) {
            // Custom 64-byte structure (like SIDE-KEYBOARD)
            // Byte 0: Modifiers (0xAA in example)
            // Byte 1: Status/knob (0xFA in example)
            // Byte 2: First key code (0x0A = G in example - maybe knob)
            // Bytes 3-7: Maybe additional key codes or status
            // Bytes 8+: Additional key codes at different positions
            // Byte 9: Maybe knob status (changes: 0x00, 0x01, 0x02, 0x03, 0x04, 0x05)
            
            // Detect if this is knob input or real key
            // Knob usually sends fixed key codes (G=0x0A, A=0x04) with variable status
            const byte0 = data.getUint8(0);
            const byte1 = data.getUint8(1);
            const byte2 = data.getUint8(2);
            const byte8 = data.getUint8(8);
            const byte9 = data.getUint8(9);
            
            // Detect start of profile loading: 0xAA, 0xFB, 0x01
            if (byte0 === 0xAA && byte1 === 0xFB && byte2 === 0x01) {
                // Reset timeout for initial state if exists
                if (this.initialStateTimeout) {
                    clearTimeout(this.initialStateTimeout);
                    this.initialStateTimeout = null;
                }
                
                // Don't determine which profile is loading immediately - wait for mappings to load
                // then check if profile with same mappings already exists
                this.isReadingProfile = true;
                this.profileKeyMappings = [];
                this.currentProfileKeyIndex = 0;
                this.profileReportCount = 0;
                this.currentProfileIndex = -1; // Set to -1 until profile is determined
                
                // Reset timeout if exists
                if (this.profileTimeout) {
                    clearTimeout(this.profileTimeout);
                }
                this.logInput('System', `📥 Starting profile loading (signal 0xFB)...`);
                return; // Skip processing - this is just a signal
            }
            
            // Automatically detect start of profile loading: 0xAA, 0x07, 0x3A with 0x20 separator
            // (when there's no previous 0xAA, 0xFB, 0x01 signal - initial loading)
            if (!this.isReadingProfile && byte0 === 0xAA && byte1 === 0x07 && byte2 === 0x3A && byte8 === 0x20) {
                // Check if report contains valid mappings (0x20, modifier, keyCode structure)
                let hasValidMappings = false;
                for (let i = 8; i < data.byteLength - 3; i++) {
                    if (data.getUint8(i) === 0x20) {
                        const keyCode = data.getUint8(i + 2);
                        if (keyCode >= 0x04 && keyCode <= 0xE7) {
                            hasValidMappings = true;
                            break;
                        }
                    }
                }
                
                if (hasValidMappings) {
                    // If this is first loading, maybe it's current keyboard state
                    if (this.profiles.size === 0 && !this.isReadingInitialState) {
                        this.isReadingInitialState = true;
                        this.logInput('System', '📖 Reading current keyboard state...');
                    }
                    
                    // Don't determine which profile is loading immediately - wait for mappings to load
                    // then check if profile with same mappings already exists
                    this.isReadingProfile = true;
                    this.profileKeyMappings = [];
                    this.currentProfileKeyIndex = 0;
                    this.profileReportCount = 0;
                    this.currentProfileIndex = -1; // Postavi na -1 dok se ne utvrdi koji profil je
                    
                    // Resetuj timeout ako postoji
                    if (this.profileTimeout) {
                        clearTimeout(this.profileTimeout);
                    }
                    this.logInput('System', `📥 Starting profile loading (automatic detection)...`);
                }
            }
            
            // If profile is loading and report has structure with 0x20 separator
            if (this.isReadingProfile && byte0 === 0xAA && byte1 === 0x07 && byte2 === 0x3A) {
                // Structure: 0xAA, 0x07, 0x3A, ..., 0x20, modifier, keyCode, 0x00, 0x20, modifier, keyCode, 0x00, ...
                // Parse key combinations and accumulate them
                this.profileReportCount++;
                this.parseProfileMappings(data, true); // true = accumulate, don't reset
                
                // Set timeout - if no new reports for 500ms, finish loading
                if (this.profileTimeout) {
                    clearTimeout(this.profileTimeout);
                }
                this.profileTimeout = setTimeout(() => {
                    if (this.isReadingProfile && this.profileKeyMappings.length > 0) {
                        // Save profile
                        const profileMappings = new Map();
                        this.profileKeyMappings.forEach(mapping => {
                            profileMappings.set(mapping.keyIndex, {
                                modifier: mapping.modifier,
                                keyCode: mapping.keyCode
                            });
                        });
                        
                        // Check if profile with same mappings already exists
                        let existingProfileIndex = -1;
                        for (const [profileIdx, profile] of this.profiles.entries()) {
                            if (profile.loaded && profile.mappings.size === profileMappings.size) {
                                // Check if all mappings match
                                let allMatch = true;
                                for (const [keyIndex, mapping] of profileMappings.entries()) {
                                    const existingMapping = profile.mappings.get(keyIndex);
                                    if (!existingMapping || 
                                        existingMapping.keyCode !== mapping.keyCode || 
                                        existingMapping.modifier !== mapping.modifier) {
                                        allMatch = false;
                                        break;
                                    }
                                }
                                if (allMatch) {
                                    existingProfileIndex = profileIdx;
                                    break;
                                }
                            }
                        }
                        
                        if (existingProfileIndex >= 0) {
                            // Update existing profile
                            this.profiles.set(existingProfileIndex, {
                                mappings: profileMappings,
                                loaded: true
                            });
                            this.currentProfileIndex = existingProfileIndex;
                            this.logInput('System', `🔄 Updated existing profile ${existingProfileIndex + 1}/6. Total ${this.profileKeyMappings.length} mappings from ${this.profileReportCount} reports.`);
                        } else {
                            // Create new profile - find first free slot (0-5)
                            let newProfileIndex = -1;
                            for (let i = 0; i < 6; i++) {
                                if (!this.profiles.has(i) || !this.profiles.get(i).loaded) {
                                    newProfileIndex = i;
                                    break;
                                }
                            }
                            
                            if (newProfileIndex >= 0) {
                                this.profiles.set(newProfileIndex, {
                                    mappings: profileMappings,
                                    loaded: true
                                });
                                this.currentProfileIndex = newProfileIndex;
                                this.logInput('System', `✅ Finished loading profile ${newProfileIndex + 1}/6. Total ${this.profileKeyMappings.length} mappings from ${this.profileReportCount} reports.`);
                            } else {
                                this.logInput('System', `⚠️ All profiles are full. Ignoring new loading.`);
                                this.isReadingProfile = false;
                                return;
                            }
                        }
                        
                        let profileApplied = false; // Flag to indicate if profile is applied
                        
                        // If this is current state (first profile), apply it automatically
                        // Check if currentProfileIndex is valid (>= 0) before checking
                        if (this.isReadingInitialState && this.currentProfileIndex >= 0 && this.currentProfileIndex === 0) {
                            // Apply mappings directly
                            this.mappings.clear();
                            for (const [keyIndex, mapping] of profileMappings.entries()) {
                                if (keyIndex < 16) {
                                    this.mappings.set(keyIndex, {
                                        keyCode: mapping.keyCode,
                                        modifier: mapping.modifier
                                    });
                                }
                            }
                            this.saveMappings();
                            this.currentProfileIndex = 0; // Postavi prvi profil kao aktivan
                            this.updateVisualKeyboard(); // Ažuriraj vizuelni prikaz
                            this.updateMappingsDisplay();
                            this.updateProfilesUI(); // Ažuriraj UI za profile
                            this.isReadingInitialState = false;
                            profileApplied = true; // Mark that profile is applied
                            this.logInput('System', '✅ Current keyboard state (Profile 1) automatically applied and displayed!');
                            
                            // Clear timeout because profile is already applied
                            if (this.autoApplyFirstProfileTimeout) {
                                clearTimeout(this.autoApplyFirstProfileTimeout);
                                this.autoApplyFirstProfileTimeout = null;
                            }
                        } else if (this.currentProfileIndex >= 0 && this.currentProfileIndex === 0 && this.profiles.size === 1) {
                            // Ako je ovo prvi profil koji se učitao (bez isReadingInitialState flag-a), 
                            // automatski ga primeni
                            this.mappings.clear();
                            for (const [keyIndex, mapping] of profileMappings.entries()) {
                                if (keyIndex < 16) {
                                    this.mappings.set(keyIndex, {
                                        keyCode: mapping.keyCode,
                                        modifier: mapping.modifier
                                    });
                                }
                            }
                            this.saveMappings();
                            this.currentProfileIndex = 0; // Postavi prvi profil kao aktivan
                            this.updateVisualKeyboard(); // Ažuriraj vizuelni prikaz
                            this.updateMappingsDisplay();
                            this.updateProfilesUI(); // Ažuriraj UI za profile
                            profileApplied = true; // Mark that profile is applied
                            this.logInput('System', '✅ First profile automatically applied and displayed!');
                            
                            // Clear timeout because profile is already applied
                            if (this.autoApplyFirstProfileTimeout) {
                                clearTimeout(this.autoApplyFirstProfileTimeout);
                                this.autoApplyFirstProfileTimeout = null;
                            }
                        }
                        
                        // Update UI for profiles (always, to show current state, including active profile)
                        this.updateProfilesUI();
                        
                        this.isReadingProfile = false;
                    }
                }, 500);
                
                return; // Ne obradi kao obične key codes
            }
            
            // If byte1 = 0xFA and byte2 = 0x0A (G), it's probably a knob
            // If byte9 is in range 0x00-0x05, it's probably knob status
            // But keys might also have byte9 in that range, so check both byte1 and byte2
            const isKnobInput = (byte1 === 0xFA && byte2 === 0x0A) || (byte1 === 0xFA && byte2 === 0x0A && byte9 >= 0x00 && byte9 <= 0x05);
            
            if (isKnobInput) {
                // This is knob input - log but don't process as standard key
                this.logInput('HID', `🔄 Knob input detected: Status=${byte9} (0x${byte9.toString(16).toUpperCase()}), Key codes: G(0x0A), A(0x04)`);
                this.logInput('HID', `💡 Knob input ignored. Waiting for input reports from keys...`);
                // Don't add these key codes to list - they're fixed codes for knob
                // Instead, maybe they should be mapped to specific actions
                return; // Skip processing knob input
            }
            
            // If not knob input, maybe it's a real key - check if it has valid key codes
            // Maybe keys send input reports with different structure
            this.logInput('HID', `🔍 Detected input that is NOT a knob! Checking structure...`);
            
            // If not knob input, log that it might be a real key
            this.logInput('HID', `✅ Detected input that is NOT a knob! Byte1=${byte1.toString(16).toUpperCase()}, Byte2=${byte2.toString(16).toUpperCase()}, Byte8=${byte8.toString(16).toUpperCase()}, Byte9=${byte9.toString(16).toUpperCase()}`);
            
            // According to log analysis, when a key is clicked on virtual keyboard:
            // Byte 0: 0xAA (modifier/status)
            // Byte 1: 0x10 (M) - always present
            // Byte 2: 0x01 (flag)
            // Byte 8: 0x20 (3) - always present
            // Byte 10: variable key code (key that is clicked)
            // byte0 is already declared above
            const byte10 = data.byteLength > 10 ? data.getUint8(10) : 0;
            
            // Detect virtual keyboard structure: 0xAA, 0x10, 0x01, ..., 0x20, modifier, keyCode, 0x00
            if (byte0 === 0xAA && byte1 === 0x10 && byte2 === 0x01 && byte8 === 0x20) {
                // This CAN be input from virtual keyboard OR from physical HID keyboard
                // Structure: byte 8 = 0x20 (separator), byte 9 = modifier, byte 10 = keyCode, byte 11 = 0x00
                const virtualModifier = byte9; // Modifier from byte 9
                if (byte10 >= 0x04 && byte10 <= 0xE7) {
                    // Ignore fixed key codes (M=0x10, 3=0x20) - they're always present
                    // Use only variable key code from byte 10
                    const modifierName = this.getModifierName(virtualModifier);
                    const keyName = this.getHIDKeyName(byte10);
                    
                    // Check if a key in 4x4 grid is selected for automatic mapping
                    if (this.selectedKeyIndex !== null && this.selectedKeyIndex >= 0 && this.selectedKeyIndex < 16) {
                        // If key is selected, this is probably a click on virtual keyboard (original site)
                        // Automatically map to selected key
                        this.mappings.set(this.selectedKeyIndex, {
                            keyCode: byte10,
                            modifier: virtualModifier
                        });
                        this.saveMappings();
                        this.updateMappingsDisplay();
                        this.updateVisualKeyboard();
                        
                        const modifierDisplay = modifierName ? modifierName + '+' : '';
                        this.logInput('System', `✅ Automatic mapping: Key ${this.selectedKeyIndex} → ${modifierDisplay}${keyName}`);
                        this.logInput('HID', `🎉 Detected click on virtual keyboard! ${modifierDisplay}${keyName} (Key code: ${byte10}, 0x${byte10.toString(16).toUpperCase()}, Modifier: 0x${virtualModifier.toString(16).toUpperCase()})`);
                        
                        // Send command to keyboard
                        if (this.device && this.device.opened) {
                            this.sendKeyMappingCommand(this.selectedKeyIndex, byte10, virtualModifier).catch(err => {
                                console.error('Error sending command:', err);
                            });
                        }
                        
                        // Reset selection
                        this.deselectAllKeys();
                        this.selectedKeyIndex = null;
                        
                        // Don't add to keyCodes - already mapped
                        return;
                    } else {
                        // No key selected - this is probably a click on physical key on HID keyboard
                        // Check if mapping exists for this key code
                        let foundMapping = false;
                        for (const [keyIndex, mapping] of this.mappings.entries()) {
                            const mappedKeyCode = typeof mapping === 'object' ? mapping.keyCode : mapping;
                            if (mappedKeyCode === byte10) {
                                // Found mapping - this is probably a click on physical key
                                foundMapping = true;
                                const modifierDisplay = modifierName ? modifierName + '+' : '';
                                this.logInput('HID', `🎯 Detected click on physical key ${keyIndex} on HID keyboard! ${modifierDisplay}${keyName} (Key code: ${byte10}, 0x${byte10.toString(16).toUpperCase()})`);
                                
                                // Simulate key press based on mapping
                                // (maybe need to send key event to system)
                                break;
                            }
                        }
                        
                        if (!foundMapping) {
                            // No mapping - maybe this is a click on virtual keyboard without selection
                            this.logInput('HID', `🎉 Detected click on virtual keyboard! ${modifierName ? modifierName + '+' : ''}${keyName} (Key code: ${byte10}, 0x${byte10.toString(16).toUpperCase()}, Modifier: 0x${virtualModifier.toString(16).toUpperCase()})`);
                        }
                        
                        // Add to keyCodes for processing
                        keyCodes.push(byte10);
                        modifierKeys = virtualModifier; // Set modifier for simulation
                    }
                } else {
                    this.logInput('HID', `⚠️ Byte 10 is not a valid key code: ${byte10} (0x${byte10.toString(16).toUpperCase()})`);
                }
            } else {
                // Nije struktura virtuelne tastature - pročitaj sve validne key codes
                this.logInput('HID', `🎉 THIS IS PROBABLY A REAL KEY! Checking key codes...`);
                
                // Pročitaj sve validne HID key codes (0x04-0xE7) iz celog report-a
                // Ignoriši specijalne kodove kao 0xFA, 0xFF, 0x02 koji mogu biti za knob ili druge funkcije
                const specialCodes = new Set([0xFA, 0xFF, 0x00, 0x01, 0xAA]); // Specijalni kodovi za knob i status
                // Ne ignoriši 0x02 - možda je validan key code
                
                for (let i = 1; i < data.byteLength; i++) {
                    const keyCode = data.getUint8(i);
                    // HID key codes su u opsegu 0x04-0xE7 (prema HID Usage Tables)
                    if (keyCode >= 0x04 && keyCode <= 0xE7 && !specialCodes.has(keyCode)) {
                        // Proveri da li već nismo dodali ovaj key code (izbegni duplikate)
                        if (!keyCodes.includes(keyCode)) {
                            keyCodes.push(keyCode);
                        }
                    }
                }
            }
        } else {
            // Standardna HID keyboard struktura:
            // Byte 0: Modifier keys (bit flags)
            // Byte 1: Reserved (obično 0)
            // Bytes 2-7: Key codes (max 6 keys)
            
            if (data.byteLength >= 2) {
                // Preskoči byte 0 (modifiers) i byte 1 (reserved)
                // Čitaj od byte 2 do kraja
                for (let i = 2; i < data.byteLength; i++) {
                    const keyCode = data.getUint8(i);
                    if (keyCode !== 0 && keyCode !== 1) { // 0 i 1 su obično reserved/empty
                        keyCodes.push(keyCode);
                    }
                }
            }
            
            // Ako nismo našli key codes na standardnim pozicijama,
            // pokušajmo da pročitamo sve non-zero bytes
            if (keyCodes.length === 0 && data.byteLength > 1) {
                for (let i = 1; i < data.byteLength; i++) {
                    const keyCode = data.getUint8(i);
                    // HID key codes su u opsegu 0x04-0xE7
                    if (keyCode >= 0x04 && keyCode <= 0xE7) {
                        keyCodes.push(keyCode);
                    }
                }
            }
        }

        // Process each pressed key
        if (keyCodes.length > 0) {
            this.logInput('HID', `🎉 Found ${keyCodes.length} key code(s): [${keyCodes.map(k => `0x${k.toString(16).toUpperCase()}`).join(', ')}]`);
            this.logInput('HID', `🎉 THESE ARE REAL KEYS! Processing...`);
            keyCodes.forEach(keyCode => {
                this.processHIDKey(keyCode, modifierKeys);
            });
        } else {
            // If no key codes, check if there are modifiers or it's a key release
            if (modifierKeys !== 0) {
                this.logInput('HID', `Only modifier keys: 0x${modifierKeys.toString(16).padStart(2, '0').toUpperCase()}`);
            } else if (this.lastHIDKeyCode) {
                // Maybe key release - all bytes are 0
                this.logInput('HID', `Key release for: ${this.lastHIDKeyCode}`);
                this.lastHIDKeyCode = null;
            } else {
                // No key codes, no modifiers - maybe empty report or different structure
                this.logInput('HID', `⚠️ No key codes in report. Structure may not be standard.`);
            }
        }
    }

    /**
     * Process HID key code
     */
    processHIDKey(hidKeyCode, modifierKeys) {
        // Validate HID key code (according to HID Usage Tables, key codes are 0x04-0xE7)
        // But some keyboards also use other values for special functions (knob, etc.)
        if (hidKeyCode < 0x04 || hidKeyCode > 0xE7) {
            // Maybe special code for knob or other function
            // Log but don't process as standard key
            this.logInput('HID', `Special code (knob?): ${hidKeyCode} (0x${hidKeyCode.toString(16).toUpperCase()})`);
            return;
        }

        // If in source key capture mode
        if (this.capturingSourceKey) {
            this.lastHIDKeyCode = hidKeyCode;
            this.updateSourceKeyDisplay(hidKeyCode);
            this.capturingSourceKey = false;
            document.getElementById('sourceKey').blur();
            this.logInput('System', `Captured HID key code: ${hidKeyCode} (0x${hidKeyCode.toString(16).toUpperCase()})`);
            return;
        }
        
        // If in mapping mode and key code from virtual keyboard was received
        // According to analysis, when clicking a key on virtual keyboard, input report arrives
        // with key code at byte 10. If key in 4x4 grid is selected, automatically map.
        if (this.isMappingMode && (this.selectedKeyIndex !== null || this.selectedKnobIndex !== null)) {
            const hidKeyIndex = this.selectedKeyIndex !== null ? this.selectedKeyIndex : -(this.selectedKnobIndex + 1);
            this.lastHIDKeyCode = hidKeyIndex;
            this.lastStandardKeyCode = hidKeyCode; // Key code from virtual keyboard
            this.updateSourceKeyDisplay(hidKeyIndex);
            
            const keyName = this.getHIDKeyName(hidKeyCode);
            this.updateTargetKeyDisplay(hidKeyCode, keyName, null);
            
            // Automatically add mapping
            this.addMapping();
            
            // Reset mapping mode
            this.isMappingMode = false;
            this.deselectAllKeys();
            
            this.logInput('System', `✅ Automatic mapping added: Key ${hidKeyIndex} → ${keyName} (HID Code: ${hidKeyCode})`);
            return;
        }

        // Check if mapping exists for this key code
        if (this.mappings.has(hidKeyCode)) {
            const mapping = this.mappings.get(hidKeyCode);
            const mappedKeyCode = typeof mapping === 'object' ? mapping.keyCode : mapping;
            const mappingModifier = typeof mapping === 'object' ? mapping.modifier : 0;
            // Combine modifier from mapping with modifier from input report
            const combinedModifier = mappingModifier | modifierKeys;
            this.simulateKeyPress(mappedKeyCode, combinedModifier);
            this.logInput('Mapped', `HID Key ${hidKeyCode} (0x${hidKeyCode.toString(16).toUpperCase()}) → Standard Key ${mappedKeyCode}`);
        } else {
            // Log original input with HID key name if known
            const keyName = this.getHIDKeyName(hidKeyCode);
            this.logInput('HID', `Key: ${keyName} (Code: ${hidKeyCode}, 0x${hidKeyCode.toString(16).toUpperCase()}), Modifiers: 0x${modifierKeys.toString(16).padStart(2, '0').toUpperCase()}`);
        }

        this.lastHIDKeyCode = hidKeyCode;
    }
    
    /**
     * Parse mappings from profile
     * Structure: 0xAA, 0x07, 0x3A, ..., 0x20, modifier, keyCode, 0x00, 0x20, modifier, keyCode, 0x00, ...
     * @param {DataView} data - Input report data
     * @param {boolean} accumulate - Whether to accumulate mappings or reset the list
     */
    parseProfileMappings(data, accumulate = false) {
        const mappings = accumulate ? [...this.profileKeyMappings] : [];
        let i = 8; // Start from byte 8 (after 0xAA, 0x07, 0x3A, ...)
        let mappingIndex = mappings.length; // Sequential number of mapping (0-15 for 4x4 grid)
        
        while (i < data.byteLength - 3 && mappingIndex < 16) {
            // Search for separator 0x20
            if (data.getUint8(i) === 0x20) {
                const modifier = data.getUint8(i + 1);
                const keyCode = data.getUint8(i + 2);
                const nextByte = data.getUint8(i + 3); // Should be 0x00
                
                // Validation: keyCode must be in range 0x04-0xE7
                if (keyCode >= 0x04 && keyCode <= 0xE7) {
                    // Use sequential number of mapping as key index (0-15)
                    // If accumulating, skip duplicates (same keyIndex)
                    const existingMapping = mappings.find(m => m.keyIndex === mappingIndex);
                    if (!existingMapping || !accumulate) {
                        mappings.push({
                            keyIndex: mappingIndex,
                            modifier: modifier, // 0x00 = no modifier, 0x01 = Ctrl, etc.
                            keyCode: keyCode
                        });
                        
                        const modifierName = this.getModifierName(modifier);
                        const keyName = this.getHIDKeyName(keyCode);
                        this.logInput('System', `📋 Profile: Key ${mappingIndex} → ${modifierName ? modifierName + '+' : ''}${keyName} (0x${keyCode.toString(16).toUpperCase()})`);
                        
                        mappingIndex++; // Next key index
                    }
                }
                
                i += 4; // Skip 0x20, modifier, keyCode, 0x00
            } else {
                i++;
            }
        }
        
        this.profileKeyMappings = mappings;
        
        if (!accumulate && mappings.length > 0) {
            this.logInput('System', `✅ Loaded ${mappings.length} mappings from profile`);
            // Automatically apply mappings to keys in 4x4 grid
            this.applyProfileMappings();
            this.isReadingProfile = false;
        } else if (accumulate) {
            this.logInput('System', `📋 Accumulated ${mappings.length} mappings (report ${this.profileReportCount})`);
        }
    }
    
    /**
     * Return modifier name based on code
     */
    getModifierName(modifier) {
        // Modifier can be a combination (bit flags)
        // 0x01 = Ctrl, 0x02 = Shift, 0x04 = Alt, 0x08 = Win
        // 0x03 = Ctrl+Shift, 0x05 = Ctrl+Alt, etc.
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
     * Apply mappings from profile to keys
     * @param {number|null} profileIndex - Index of profile to apply (0-5), or null for current profile
     */
    async applyProfileMappings(profileIndex = null) {
        // If profile is provided, use it, otherwise use current profile
        const targetProfileIndex = profileIndex !== null ? profileIndex : this.currentProfileIndex;
        const profile = this.profiles.get(targetProfileIndex);
        
        if (!profile || !profile.loaded) {
            // If profile is not loaded, try to use current mappings from profileKeyMappings
            if (this.profileKeyMappings.length === 0) {
                this.logInput('System', `⚠️ Profile ${targetProfileIndex + 1} is not loaded and has no mappings.`);
                return;
            }
            
            // Use current mappings
            this.logInput('System', `🔄 Applying ${this.profileKeyMappings.length} mappings from profile...`);
            
            for (const mapping of this.profileKeyMappings) {
                if (mapping.keyIndex < 16) {
                    this.mappings.set(mapping.keyIndex, {
                        keyCode: mapping.keyCode,
                        modifier: mapping.modifier
                    });
                    
                    if (this.device && this.device.opened) {
                        await this.sendKeyMappingCommand(mapping.keyIndex, mapping.keyCode, mapping.modifier);
                    }
                    
                    const modifierName = this.getModifierName(mapping.modifier);
                    const keyName = this.getHIDKeyName(mapping.keyCode);
                    this.logInput('System', `✅ Mapping ${mapping.keyIndex}: ${modifierName ? modifierName + '+' : ''}${keyName}`);
                }
            }
            
            this.saveMappings();
            this.updateMappingsDisplay();
            this.updateVisualKeyboard();
            this.logInput('System', `✅ Profile applied! ${this.profileKeyMappings.length} mappings active.`);
            return;
        }
        
        // Koristi sačuvani profil
        this.logInput('System', `🔄 Applying profile ${targetProfileIndex + 1}/6 (${profile.mappings.size} mappings)...`);
        
        // Resetuj trenutna mapiranja
        this.mappings.clear();
        
        // Primeni mapiranja iz profila
        for (const [keyIndex, mapping] of profile.mappings.entries()) {
            if (keyIndex < 16) { // 4x4 grid ima 16 tastera (0-15)
                // Sačuvaj mapiranje sa modifier-om
                this.mappings.set(keyIndex, {
                    keyCode: mapping.keyCode,
                    modifier: mapping.modifier
                });
                
                // Pošalji command na tastaturu da mapira ovaj taster
                if (this.device && this.device.opened) {
                    await this.sendKeyMappingCommand(keyIndex, mapping.keyCode, mapping.modifier);
                }
                
                const modifierName = this.getModifierName(mapping.modifier);
                const keyName = this.getHIDKeyName(mapping.keyCode);
                this.logInput('System', `✅ Mapiranje ${keyIndex}: ${modifierName ? modifierName + '+' : ''}${keyName}`);
            }
        }
        
        this.currentProfileIndex = targetProfileIndex;
        this.saveMappings();
        this.updateMappingsDisplay();
        this.updateVisualKeyboard(); // Ažuriraj vizuelni 4x4 grid
        this.updateProfilesUI(); // Ažuriraj UI za profile
        this.logInput('System', `✅ Profile ${targetProfileIndex + 1}/6 applied! ${profile.mappings.size} mappings active.`);
    }
    
    /**
     * Ažuriraj UI za prikaz profila
     */
    updateProfilesUI() {
        const profilesContainer = document.getElementById('profilesContainer');
        if (!profilesContainer) return;
        
        profilesContainer.innerHTML = '';
        
        // Kreiraj UI za svaki profil (1-6)
        for (let i = 0; i < 6; i++) {
            const profile = this.profiles.get(i);
            const isActive = i === this.currentProfileIndex;
            const isLoaded = profile && profile.loaded;
            
            const profileDiv = document.createElement('div');
            profileDiv.className = `profile-item ${isActive ? 'active' : ''}`;
            profileDiv.style.cssText = `
                padding: 15px;
                margin: 10px 0;
                border: 2px solid ${isActive ? '#007bff' : '#ddd'};
                border-radius: 8px;
                background: ${isActive ? '#e7f3ff' : '#fff'};
                cursor: pointer;
                transition: all 0.2s;
            `;
            
            profileDiv.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <strong style="font-size: 1.1em;">Profil ${i + 1}</strong>
                        ${isActive ? '<span style="color: #007bff; margin-left: 10px;">● Aktivan</span>' : ''}
                        ${isLoaded ? `<span style="color: #28a745; margin-left: 10px;">✓ Učitan (${profile.mappings.size} mapiranja)</span>` : '<span style="color: #999; margin-left: 10px;">Nije učitan</span>'}
                    </div>
                    ${isLoaded ? `<button class="btn btn-primary" data-profile-index="${i}" style="padding: 5px 15px; font-size: 0.9em;">Primeni</button>` : ''}
                </div>
            `;
            
            if (isLoaded) {
                profileDiv.querySelector('button').addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.applyProfileMappings(i);
                });
            }
            
            profilesContainer.appendChild(profileDiv);
        }
    }
    
    /**
     * Ažuriraj vizuelni 4x4 grid da prikaže mapiranja
     */
    updateVisualKeyboard() {
        for (let i = 0; i < 16; i++) {
            const keyElement = document.getElementById(`key-${i}`);
            if (keyElement) {
                const mapping = this.mappings.get(i);
                if (mapping) {
                    const keyCode = typeof mapping === 'object' ? mapping.keyCode : mapping;
                    const modifier = typeof mapping === 'object' ? mapping.modifier : 0;
                    const modifierName = this.getModifierName(modifier);
                    const keyName = this.getHIDKeyName(keyCode);
                    const displayText = modifierName ? `${modifierName}+${keyName}` : keyName;
                    keyElement.textContent = displayText;
                    keyElement.style.background = '#e3f2fd'; // Plava pozadina za mapirane tastere
                    keyElement.style.borderColor = '#2196f3';
                } else {
                    keyElement.textContent = `Key ${i}`;
                    keyElement.style.background = '#fff';
                    keyElement.style.borderColor = '#ddd';
                }
            }
        }
    }

    /**
     * Vrati ime HID key-a na osnovu key code-a
     * Prema HID Usage Tables za Keyboard/Keypad Page (0x07)
     */
    getHIDKeyName(keyCode) {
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
     * Simulacija pritiska tastera sa mapiranim key code-om
     */
    simulateKeyPress(keyCode, modifierKeys) {
        // Kreiraj KeyboardEvent sa mapiranim key code-om
        const event = new KeyboardEvent('keydown', {
            keyCode: keyCode,
            code: this.getKeyCodeString(keyCode),
            key: this.getKeyString(keyCode),
            bubbles: true,
            cancelable: true
        });

        // Dispatch event na document
        document.dispatchEvent(event);
    }

    /**
     * Obrada standardnih key-eva (za mapiranje target key-a)
     */
    handleStandardKeyDown(event) {
        if (this.capturingTargetKey) {
            event.preventDefault();
            const keyCode = event.keyCode || event.which;
            const key = event.key;
            const code = event.code;
            this.lastStandardKeyCode = keyCode;
            this.updateTargetKeyDisplay(keyCode, key, code);
            this.capturingTargetKey = false;
            document.getElementById('targetKey').blur();
        }
    }

    handleStandardKeyUp(event) {
        // Možemo dodati logiku za key up ako je potrebno
    }

    /**
     * Počni hvatanje source key-a sa HID tastature
     */
    startCapturingSourceKey() {
        if (!this.device || !this.device.opened) {
            alert('Please connect to HID keyboard first!');
            document.getElementById('sourceKey').blur();
            return;
        }
        this.capturingSourceKey = true;
        document.getElementById('sourceKey').value = 'Press a key on HID keyboard...';
        document.getElementById('sourceKeyDisplay').textContent = 'Waiting...';
    }

    /**
     * Počni hvatanje target key-a sa standardne tastature
     */
    startCapturingTargetKey() {
        this.capturingTargetKey = true;
        document.getElementById('targetKey').value = 'Press a key on regular keyboard...';
        document.getElementById('targetKeyDisplay').textContent = 'Waiting...';
    }

    /**
     * Ažuriraj prikaz source key-a
     */
    updateSourceKeyDisplay(hidKeyCode) {
        document.getElementById('sourceKey').value = `HID Key Code: ${hidKeyCode}`;
        document.getElementById('sourceKeyDisplay').textContent = `0x${hidKeyCode.toString(16).toUpperCase()}`;
    }

    /**
     * Ažuriraj prikaz target key-a
     */
    updateTargetKeyDisplay(keyCode, key, code) {
        const keyString = key || code || `Key ${keyCode}`;
        document.getElementById('targetKey').value = keyString;
        document.getElementById('targetKeyDisplay').textContent = keyCode 
            ? `Code: ${keyCode}` 
            : code;
        
        // Ažuriraj vizuelni prikaz mapiranja na selektovanom tasteru/knob-u
        if (this.selectedKeyIndex !== null) {
            const keyElement = document.getElementById(`key-${this.selectedKeyIndex}`);
            if (keyElement) {
                const mappingDisplay = keyElement.querySelector('.key-mapping-display');
                if (mappingDisplay) {
                    mappingDisplay.textContent = keyString;
                    mappingDisplay.style.color = '#007bff';
                }
            }
        }
        
        if (this.selectedKnobIndex !== null) {
            const knobElement = document.getElementById(`knob-${this.selectedKnobIndex}`);
            if (knobElement) {
                const mappingDisplay = knobElement.querySelector('.knob-mapping-display');
                if (mappingDisplay) {
                    mappingDisplay.textContent = keyString;
                    mappingDisplay.style.color = '#007bff';
                }
            }
        }
    }

    /**
     * Dodaj novo mapiranje
     */
    async addMapping() {
        if (this.lastHIDKeyCode === null || this.lastStandardKeyCode === null) {
            alert('Please select both source and target key first!');
            return;
        }

        // Dodaj mapiranje
        // Sačuvaj mapiranje u novom formatu (objekat sa keyCode i modifier)
        this.mappings.set(this.lastHIDKeyCode, {
            keyCode: this.lastStandardKeyCode,
            modifier: 0 // Bez modifiera za ručno dodata mapiranja
        });
        this.saveMappings();
        this.updateMappingsDisplay();
        
        // Pošalji command na HID tastaturu da mapira ovaj taster
        // Prema analizi sdcx-tech.com, oni verovatno šalju output report sa command-om za mapiranje
        if (this.device && this.device.opened) {
            await this.sendKeyMappingCommand(this.lastHIDKeyCode, this.lastStandardKeyCode);
        }
        
        // Resetuj input polja
        document.getElementById('sourceKey').value = '';
        document.getElementById('targetKey').value = '';
        document.getElementById('sourceKeyDisplay').textContent = '-';
        document.getElementById('targetKeyDisplay').textContent = '-';
        const lastHIDKey = this.lastHIDKeyCode;
        const lastStandardKey = this.lastStandardKeyCode;
        this.lastHIDKeyCode = null;
        this.lastStandardKeyCode = null;
        this.selectedKeyIndex = null;
        this.selectedKnobIndex = null;
        this.deselectAllKeys();

        this.logInput('System', `Added mapping: HID ${lastHIDKey} → Key ${lastStandardKey}`);
    }

    /**
     * Ažuriraj prikaz svih mapiranja
     */
    updateMappingsDisplay() {
        const container = document.getElementById('mappingsContainer');
        
        if (this.mappings.size === 0) {
            container.innerHTML = '<p class="empty-state">Nema aktivnih mapiranja. Dodaj mapiranje iznad.</p>';
            return;
        }

        container.innerHTML = '';
        this.mappings.forEach((mapping, hidKey) => {
            const keyCode = typeof mapping === 'object' ? mapping.keyCode : mapping;
            const modifier = typeof mapping === 'object' ? mapping.modifier : 0;
            const modifierName = this.getModifierName(modifier);
            const keyName = this.getHIDKeyName(keyCode);
            const displayText = modifierName ? `${modifierName}+${keyName}` : keyName;
            
            const entry = document.createElement('div');
            entry.className = 'mapping-entry';
            entry.innerHTML = `
                <div class="mapping-entry-info">
                    <span class="mapping-entry-code">HID Key ${hidKey} (0x${hidKey.toString(16).toUpperCase()})</span>
                    →
                    <span class="mapping-entry-code">${displayText}</span>
                </div>
                <button class="btn btn-danger" data-hid-key="${hidKey}">Obriši</button>
            `;
            
            entry.querySelector('button').addEventListener('click', () => {
                this.removeMapping(hidKey);
            });
            
            container.appendChild(entry);
        });
        
        // Ažuriraj i vizuelni 4x4 grid
        this.updateVisualKeyboard();
    }

    /**
     * Ukloni mapiranje
     */
    removeMapping(hidKey) {
        this.mappings.delete(hidKey);
        this.saveMappings();
        this.updateMappingsDisplay();
        this.logInput('System', `Removed mapping for HID Key ${hidKey}`);
    }

    /**
     * Sačuvaj mapiranja u localStorage
     */
    saveMappings() {
        const mappingsArray = Array.from(this.mappings.entries());
        localStorage.setItem('hidKeyboardMappings', JSON.stringify(mappingsArray));
    }

    /**
     * Učitaj mapiranja iz localStorage
     */
    loadMappings() {
        const saved = localStorage.getItem('hidKeyboardMappings');
        if (saved) {
            try {
                const mappingsArray = JSON.parse(saved);
                this.mappings = new Map(mappingsArray);
                this.updateMappingsDisplay();
            } catch (error) {
                console.error('Error loading mappings:', error);
            }
        }
    }

    /**
     * Ažuriraj UI nakon konekcije/diskonekcije
     */
    updateUI() {
        const isConnected = this.device && this.device.opened;
        
        document.getElementById('connectBtn').disabled = isConnected;
        document.getElementById('disconnectBtn').disabled = !isConnected;
        document.getElementById('testConnectionBtn').disabled = !isConnected;
        document.getElementById('addMappingBtn').disabled = !isConnected;
        document.getElementById('sendOutputReportBtn').disabled = !isConnected;
        
        const deviceInfo = document.getElementById('deviceInfo');
        const statusSpan = document.getElementById('connectionStatus');
        
        if (isConnected) {
            deviceInfo.classList.remove('hidden');
            document.getElementById('deviceName').textContent = 
                this.device.productName || `Vendor: ${this.device.vendorId}, Product: ${this.device.productId}`;
            statusSpan.textContent = 'Konektovano';
            statusSpan.className = 'status-connected';
        } else {
            deviceInfo.classList.add('hidden');
            statusSpan.textContent = 'Nije konektovano';
            statusSpan.className = 'status-disconnected';
        }
    }

    /**
     * Pokušaj da eksplicitno request-uješ input report-e
     * Neki uređaji zahtevaju eksplicitno čitanje pre nego što počnu da šalju input report-e
     */
    async tryRequestInputReports() {
        if (!this.device) return;

        try {
            const reportIds = this.getInputReportIds();
            this.logInput('System', `Attempting to request input reports with IDs: [${reportIds.join(', ')}]`);
            
            // Pokušaj da request-uješ input report sa ID 0 (ako postoji)
            if (reportIds.includes(0) || reportIds.length === 0) {
                try {
                    // WebHID API ne dozvoljava eksplicitno čitanje input report-a,
                    // ali možemo da proverimo da li event listener radi
                    this.logInput('System', '💡 Input reports are read via event listener. Press keys on HID keyboard.');
                } catch (error) {
                    this.logInput('System', `⚠️ Cannot request input report: ${error.message}`);
                }
            }
        } catch (error) {
            this.logInput('System', `⚠️ Error requesting input report: ${error.message}`);
            console.error('Greška pri request-ovanju input report-a:', error);
        }
    }

    /**
     * Pošalji command na HID tastaturu da mapira određeni taster na određenu akciju
     * Prema analizi sdcx-tech.com, oni koriste format sa type, value1, value2, value3
     * Na primer: type=32, value1=1 (modifier), value2=4 (key code), value3=0
     * 
     * @param {number} hidKeyIndex - Indeks tastera na HID tastaturi (0-15 za 4x4 grid, negativan za knob-ove)
     * @param {number} targetKeyCode - Key code tastera na običnoj tastaturi (HID usage code)
     * @param {number} modifier - Modifier flag (0x00 = bez modifiera, 0x01 = Ctrl, itd.)
     */
    async sendKeyMappingCommand(hidKeyIndex, targetKeyCode, modifier = 0) {
        if (!this.device || !this.device.opened) {
            this.logInput('System', '⚠️ Uređaj nije konektovan. Ne mogu da pošaljem command za mapiranje.');
            return;
        }

        try {
            const reportId = 0;
            
            // Prema analizi sdcx-tech.com, oni koriste write(e) gde je e.slice(1) - prvi byte se preskače
            // Format: [command_byte, key_index, type, value1, value2, value3]
            // Za obične tastere: type=32, value1=0 (bez modifiera), value2=key_code, value3=0
            // Za modifier kombinacije: type=32, value1=modifier, value2=key_code, value3=0
            
            // Proveri da li je targetKeyCode već HID usage code (0x04-0xE7) ili browser key code
            // HID usage codes su u opsegu 0x04-0xE7 prema HID Usage Tables
            let hidUsageCode;
            if (targetKeyCode >= 0x04 && targetKeyCode <= 0xE7) {
                // Već je HID usage code
                hidUsageCode = targetKeyCode;
            } else {
                // Konvertuj browser key code u HID usage code
                hidUsageCode = this.browserKeyCodeToHIDUsage(targetKeyCode);
            }
            
            // Prema JSON konfiguraciji, type=33 se koristi za mapiranje tastera
            // Format: [command_byte, key_index, type(33), value1(modifier), value2(key_code), value3(0)]
            // Pokušaj sa type=33 (prema JSON konfiguraciji)
            const command33 = new Uint8Array([0x01, hidKeyIndex, 33, modifier, hidUsageCode, 0]);
            await this.device.sendReport(reportId, command33.slice(1)); // Preskoči prvi byte
            const modifierName = this.getModifierName(modifier);
            this.logInput('System', `✅ Sent mapping command (type=33): Key ${hidKeyIndex} → ${modifierName ? modifierName + '+' : ''}HID Usage ${hidUsageCode} (KeyCode ${targetKeyCode})`);
            
            // Takođe pošalji sa type=32 (za kompatibilnost)
            const command32 = new Uint8Array([0x01, hidKeyIndex, 32, modifier, hidUsageCode, 0]);
            await this.device.sendReport(reportId, command32.slice(1)); // Preskoči prvi byte
            this.logInput('System', `✅ Sent mapping command (type=32): Key ${hidKeyIndex} → ${modifierName ? modifierName + '+' : ''}HID Usage ${hidUsageCode} (KeyCode ${targetKeyCode})`);
            
        } catch (error) {
            this.logInput('System', `❌ Greška pri slanju command-a za mapiranje: ${error.message}`);
            console.error('Greška pri slanju command-a za mapiranje:', error);
        }
    }
    
    /**
     * Konvertuj browser key code u HID usage code
     * Prema HID Usage Tables za Keyboard/Keypad Page (0x07)
     */
    browserKeyCodeToHIDUsage(keyCode) {
        // Mapping browser key codes to HID usage codes
        // Ovo je osnovno mapiranje, možda treba proširiti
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
        
        return keyCodeMap[keyCode] || keyCode; // Ako nema mapiranja, koristi originalni key code
    }

    /**
     * Pokušaj da aktiviraš uređaj slanjem feature report-a ili output report-a
     * Neki uređaji zahtevaju aktivaciju pre nego što počnu da šalju input report-e
     */
    async tryActivateDevice() {
        if (!this.device) return;

        try {
            // Proveri da li uređaj ima output report-e ili feature report-e
            const hasOutputReports = this.device.collections.some(c => 
                c.outputReports && c.outputReports.length > 0
            );
            const hasFeatureReports = this.device.collections.some(c => 
                c.featureReports && c.featureReports.length > 0
            );

            this.logInput('System', `Output Reports: ${hasOutputReports ? 'Da' : 'Ne'}, Feature Reports: ${hasFeatureReports ? 'Da' : 'Ne'}`);

            // Prema analizi sdcx-tech.com koda, koriste sendReport(0, data)
            // Pokušaj da pošalješ output report sa report ID 0
            try {
                const reportId = 0;
                
                // Pokušaj sa različitim command-ima da aktiviraš input report-e
                // Neki uređaji zahtevaju specifičan command pre nego što počnu da šalju input report-e
                // Prema analizi sdcx-tech.com, oni koriste write() sa slice(1) - prvi byte se preskače
                // Možda treba da se pošalje command koji aktivira input report-e za tastere
                // Prema chunk-u koji se učitava nakon konekcije, mcu_type je "951"
                // Možda treba da se pošalje command koji aktivira input report-e za tastere
                const activationCommands = [
                    new Uint8Array([0x00]), // Prazan report
                    new Uint8Array([0x01]), // Command 1 - možda aktivacija
                    new Uint8Array([0x02]), // Command 2 - možda enable input
                    new Uint8Array([0x03]), // Command 3 - možda enable keyboard input
                    new Uint8Array([0x04]), // Command 4 - možda enable tastere
                    new Uint8Array([0x05]), // Command 5 - možda enable sve input-e
                    new Uint8Array([0x06]), // Command 6 - možda enable tastere (dodatni)
                    new Uint8Array([0x07]), // Command 7 - možda enable tastere (dodatni)
                    new Uint8Array([0x08]), // Command 8 - možda enable tastere (dodatni)
                    new Uint8Array([0x09]), // Command 9 - možda enable tastere (dodatni)
                    new Uint8Array([0x0A]), // Command A - možda enable tastere (dodatni)
                    new Uint8Array([0xFF]), // Command FF - možda reset/aktivacija
                ];
                
                // Prema analizi sdcx-tech.com koda, oni koriste write(e) gde je e.slice(1) - prvi byte se preskače
                // Možda treba da se pošalje command sa prvim byte-om koji se preskače
                // Pokušaj sa oba pristupa: sa i bez prvog byte-a
                for (let i = 0; i < activationCommands.length; i++) {
                    try {
                        // Pristup 1: Pošalji direktno (kao što sada radimo)
                        await this.device.sendReport(reportId, activationCommands[i]);
                        const cmdHex = Array.from(activationCommands[i]).map(b => '0x' + b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
                        this.logInput('System', `✅ Sent command ${i + 1}/${activationCommands.length} with ID ${reportId}: [${cmdHex}]`);
                        
                        // Pristup 2: Pošalji sa prvim byte-om koji se preskače (kao u sdcx-tech.com kodu)
                        // Dodaj prvi byte (npr. 0x00) i pošalji ostatak
                        const commandWithPrefix = new Uint8Array([0x00, ...activationCommands[i]]);
                        await this.device.sendReport(reportId, commandWithPrefix.slice(1)); // Preskoči prvi byte
                        const cmdHex2 = Array.from(commandWithPrefix).map(b => '0x' + b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
                        this.logInput('System', `✅ Sent command ${i + 1}/${activationCommands.length} (with prefix) with ID ${reportId}: [${cmdHex2}] -> slice(1)`);
                        
                        // Sačekaj malo između command-a da uređaj obradi
                        await new Promise(resolve => setTimeout(resolve, 150));
                    } catch (error) {
                        this.logInput('System', `⚠️ Greška pri slanju command-a ${i + 1}: ${error.message}`);
                    }
                }
                
                this.logInput('System', '💡 Activation commands sent. Press keys on HID keyboard to see input reports.');
                this.logInput('System', '💡 Napomena: Ako vidiš samo knob input-e (G i A key codes), to znači da tasteri još nisu aktivirani.');
                this.logInput('System', '💡 Pokušaj da pritisneš tastere na tastaturi (ne knob) i vidi da li dolaze input report-i.');
            } catch (error) {
                this.logInput('System', `⚠️ Cannot send output report with ID 0: ${error.message}`);
                // Pokušaj sa ID 3 kao fallback
                try {
                    const reportId = 3;
                    const data = new Uint8Array([0x00]);
                    await this.device.sendReport(reportId, data);
                    this.logInput('System', `✅ Sent output report with ID ${reportId} (fallback)`);
                } catch (error2) {
                    this.logInput('System', `⚠️ Cannot send output report with ID 3: ${error2.message}`);
                }
            }

            // Pokušaj da pošalješ feature report
            if (hasFeatureReports) {
                try {
                    // Pokušaj da pošalješ feature report sa ID 3
                    const reportId = 3;
                    const data = new Uint8Array([0x00]); // Prazan report
                    await this.device.sendFeatureReport(reportId, data);
                    this.logInput('System', `✅ Sent feature report with ID ${reportId}`);
                } catch (error) {
                    this.logInput('System', `⚠️ Cannot send feature report: ${error.message}`);
                }
            }

            // Pokušaj da request-uješ feature report (možda aktivira uređaj)
            if (hasFeatureReports) {
                try {
                    const reportId = 3;
                    const data = await this.device.receiveFeatureReport(reportId);
                    this.logInput('System', `✅ Primljen feature report sa ID ${reportId}, Size: ${data.byteLength}`);
                } catch (error) {
                    this.logInput('System', `⚠️ Nije moguće primiti feature report: ${error.message}`);
                }
            }

        } catch (error) {
            this.logInput('System', `⚠️ Greška pri aktivaciji uređaja: ${error.message}`);
            console.error('Greška pri aktivaciji uređaja:', error);
        }
    }

    /**
     * Dobavi sve Input Report ID-jeve sa uređaja
     */
    getInputReportIds() {
        if (!this.device) return [];
        
        const reportIds = [];
        this.device.collections.forEach((collection) => {
            if (collection.inputReports && collection.inputReports.length > 0) {
                collection.inputReports.forEach((report) => {
                    if (report.reportId !== undefined && report.reportId !== null) {
                        reportIds.push(report.reportId);
                    }
                });
            }
        });
        
        return [...new Set(reportIds)]; // Ukloni duplikate
    }

    /**
     * Loguj informacije o uređaju
     */
    logDeviceInfo() {
        if (!this.device) return;
        
        this.logInput('System', `Vendor ID: 0x${this.device.vendorId.toString(16).toUpperCase()}, Product ID: 0x${this.device.productId.toString(16).toUpperCase()}`);
        this.logInput('System', `Collections: ${this.device.collections.length}`);
        
        // Prikaži informacije o input report-ima
        this.device.collections.forEach((collection, index) => {
            if (collection.inputReports && collection.inputReports.length > 0) {
                collection.inputReports.forEach((report, reportIndex) => {
                    const reportId = report.reportId || 'N/A';
                    const itemsCount = report.items ? report.items.length : 'N/A';
                    this.logInput('System', `Collection ${index}, Input Report ${reportIndex}: ID=${reportId}, Items=${itemsCount}`);
                    
                    // Prikaži detalje o report item-ima ako postoje
                    if (report.items && report.items.length > 0) {
                        report.items.forEach((item, itemIndex) => {
                            const usage = item.usage ? `Usage: 0x${item.usage.toString(16).toUpperCase()}` : '';
                            const usagePage = item.usagePage ? `UsagePage: 0x${item.usagePage.toString(16).toUpperCase()}` : '';
                            this.logInput('System', `  Item ${itemIndex}: ${usage} ${usagePage}`);
                        });
                    }
                });
            } else {
                this.logInput('System', `Collection ${index}: Nema input report-a`);
            }
        });
    }

    /**
     * Export logova u tekstualni fajl
     */
    exportLogs() {
        if (this.logEntries.length === 0) {
            alert('Nema logova za export!');
            return;
        }
        
        const logText = this.logEntries.map(entry => entry.fullText).join('\n');
        const blob = new Blob([logText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `keyboard-mapper-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.logInput('System', `✅ Exportovano ${this.logEntries.length} log entries`);
    }
    
    /**
     * Obriši sve logove
     */
    clearLogs() {
        if (confirm('Da li ste sigurni da želite da obrišete sve logove?')) {
            const logContainer = document.getElementById('inputLog');
            logContainer.innerHTML = '<p class="empty-state">Logs cleared. Waiting for new inputs...</p>';
            this.logEntries = [];
            this.logInput('System', '🗑️ Svi logovi su obrisani');
        }
    }
    
    /**
     * Loguj input u monitoring sekciju
     */
    logInput(type, message) {
        // Uvek prikaži sistem poruke
        if (type === 'System') {
            // Sistem poruke se uvek prikazuju
        } else if (type === 'Raw' && !this.showRawData) {
            // Raw data se prikazuje samo ako je omogućeno
            return;
        } else if (!this.isMonitoring) {
            // Ostali input-i se prikazuju samo ako je monitoring omogućen
            return;
        }

        const logContainer = document.getElementById('inputLog');
        const timestamp = new Date().toLocaleTimeString();
        
        // Ukloni empty state ako postoji
        const emptyState = logContainer.querySelector('.empty-state');
        if (emptyState) {
            emptyState.remove();
        }

        const entry = document.createElement('div');
        entry.className = 'input-log-entry';
        
        // Različite boje za različite tipove
        let typeClass = 'key-info';
        if (type === 'System') typeClass = 'timestamp';
        if (type === 'Raw') typeClass = 'key-info';
        if (type === 'Mapped') typeClass = 'key-info';
        
        entry.innerHTML = `
            <span class="timestamp">[${timestamp}]</span>
            <span class="${typeClass}">[${type}]</span>
            ${message}
        `;

        logContainer.insertBefore(entry, logContainer.firstChild);
        
        // Sačuvaj log entry u buffer za export
        const logEntry = {
            timestamp,
            type,
            message,
            fullText: `[${timestamp}] [${type}] ${message}`
        };
        this.logEntries.push(logEntry);
        
        // Ograniči broj log entries u buffer-u
        if (this.logEntries.length > this.maxLogEntries) {
            this.logEntries.shift(); // Ukloni najstariji entry
        }

        // Ograniči broj prikazanih log entry-ja na 5000 (za performanse)
        while (logContainer.children.length > 5000) {
            logContainer.removeChild(logContainer.lastChild);
        }
    }

    /**
     * Konvertuj key code u string (pomoćna funkcija)
     */
    getKeyCodeString(keyCode) {
        // Osnovna mapa za česte key codes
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
     * Konvertuj key code u key string (pomoćna funkcija)
     */
    getKeyString(keyCode) {
        // Osnovna mapa za key strings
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

// Inicijalizacija kada se stranica učita
document.addEventListener('DOMContentLoaded', () => {
    window.keyboardMapper = new HIDKeyboardMapper();
});

