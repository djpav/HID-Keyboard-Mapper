/**
 * Logger Module
 * Handles logging, export, and log management
 */

class Logger {
    constructor(options = {}) {
        this.maxLogEntries = options.maxLogEntries || 10000;
        this.maxDisplayedEntries = options.maxDisplayedEntries || 5000;
        this.logEntries = [];
        this.isMonitoring = options.isMonitoring !== undefined ? options.isMonitoring : true;
        this.showRawData = options.showRawData !== undefined ? options.showRawData : true;
        this.logContainer = null;
    }

    /**
     * Initialize logger with DOM container
     * @param {string|HTMLElement} containerId - ID or element of log container
     */
    initialize(containerId) {
        if (typeof containerId === 'string') {
            this.logContainer = document.getElementById(containerId);
        } else {
            this.logContainer = containerId;
        }
    }

    /**
     * Set monitoring state
     * @param {boolean} enabled
     */
    setMonitoring(enabled) {
        this.isMonitoring = enabled;
    }

    /**
     * Set raw data display state
     * @param {boolean} enabled
     */
    setShowRawData(enabled) {
        this.showRawData = enabled;
    }

    /**
     * Log a message
     * @param {string} type - Type of log (Sistem, HID, Raw, Mapped, etc.)
     * @param {string} message - Message to log
     */
    log(type, message) {
        // Always show system messages
        if (type === 'System') {
            // System messages are always shown
        } else if (type === 'Raw' && !this.showRawData) {
            // Raw data only if enabled
            return;
        } else if (!this.isMonitoring) {
            // Other inputs only if monitoring enabled
            return;
        }

        if (!this.logContainer) {
            console.warn('Logger not initialized with container');
            return;
        }

        const timestamp = new Date().toLocaleTimeString();
        
        // Remove empty state if exists
        const emptyState = this.logContainer.querySelector('.empty-state');
        if (emptyState) {
            emptyState.remove();
        }

        const entry = document.createElement('div');
        entry.className = 'input-log-entry';
        
        // Different colors for different types
        let typeClass = 'key-info';
        if (type === 'System') typeClass = 'timestamp';
        if (type === 'Raw') typeClass = 'key-info';
        if (type === 'Mapped') typeClass = 'key-info';
        
        entry.innerHTML = `
            <span class="timestamp">[${timestamp}]</span>
            <span class="${typeClass}">[${type}]</span>
            ${message}
        `;

        this.logContainer.insertBefore(entry, this.logContainer.firstChild);
        
        // Save log entry in buffer for export
        const logEntry = {
            timestamp,
            type,
            message,
            fullText: `[${timestamp}] [${type}] ${message}`
        };
        this.logEntries.push(logEntry);
        
        // Limit log entries in buffer
        if (this.logEntries.length > this.maxLogEntries) {
            this.logEntries.shift(); // Remove oldest entry
        }

        // Limit displayed log entries (for performance)
        while (this.logContainer.children.length > this.maxDisplayedEntries) {
            this.logContainer.removeChild(this.logContainer.lastChild);
        }
    }

    /**
     * Export logs to text file
     */
    exportLogs() {
        if (this.logEntries.length === 0) {
            alert('No logs to export!');
            return;
        }

        const logText = this.logEntries
            .map(entry => entry.fullText)
            .reverse() // Reverse to show oldest first
            .join('\n');

        const blob = new Blob([logText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `hid-keyboard-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    /**
     * Clear all logs
     */
    clearLogs() {
        this.logEntries = [];
        if (this.logContainer) {
            this.logContainer.innerHTML = '<div class="empty-state">No logs yet...</div>';
        }
    }

    /**
     * Get all log entries
     * @returns {Array} Array of log entries
     */
    getLogEntries() {
        return [...this.logEntries];
    }
}

// Export as ES6 module or global
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Logger;
} else {
    window.Logger = Logger;
}

