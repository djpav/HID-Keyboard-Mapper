/**
 * Storage Module
 * Handles localStorage operations for mappings and profiles
 */

class Storage {
    constructor() {
        this.MAPPINGS_KEY = 'hidKeyboardMappings';
        this.PROFILES_KEY = 'hidKeyboardProfiles';
    }

    /**
     * Save mappings to localStorage
     * @param {Map} mappings - Map of key mappings
     */
    saveMappings(mappings) {
        try {
            const mappingsArray = Array.from(mappings.entries());
            localStorage.setItem(this.MAPPINGS_KEY, JSON.stringify(mappingsArray));
            return true;
        } catch (error) {
            console.error('Error saving mappings:', error);
            return false;
        }
    }

    /**
     * Load mappings from localStorage
     * @returns {Map} Map of key mappings
     */
    loadMappings() {
        try {
            const saved = localStorage.getItem(this.MAPPINGS_KEY);
            if (saved) {
                const mappingsArray = JSON.parse(saved);
                return new Map(mappingsArray);
            }
        } catch (error) {
            console.error('Error loading mappings:', error);
        }
        return new Map();
    }

    /**
     * Save profiles to localStorage
     * @param {Map} profiles - Map of profiles
     */
    saveProfiles(profiles) {
        try {
            // Convert Map to serializable format
            const profilesObj = {};
            profiles.forEach((profile, index) => {
                profilesObj[index] = {
                    mappings: Array.from(profile.mappings.entries()),
                    loaded: profile.loaded
                };
            });
            localStorage.setItem(this.PROFILES_KEY, JSON.stringify(profilesObj));
            return true;
        } catch (error) {
            console.error('Error saving profiles:', error);
            return false;
        }
    }

    /**
     * Load profiles from localStorage
     * @returns {Map} Map of profiles
     */
    loadProfiles() {
        try {
            const saved = localStorage.getItem(this.PROFILES_KEY);
            if (saved) {
                const profilesObj = JSON.parse(saved);
                const profiles = new Map();
                Object.keys(profilesObj).forEach(index => {
                    const profile = profilesObj[index];
                    profiles.set(parseInt(index), {
                        mappings: new Map(profile.mappings),
                        loaded: profile.loaded
                    });
                });
                return profiles;
            }
        } catch (error) {
            console.error('Error loading profiles:', error);
        }
        return new Map();
    }

    /**
     * Clear all stored data
     */
    clear() {
        localStorage.removeItem(this.MAPPINGS_KEY);
        localStorage.removeItem(this.PROFILES_KEY);
    }
}

// Export as ES6 module or global
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Storage;
} else {
    window.Storage = Storage;
}

