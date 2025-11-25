# HID Keyboard Mapper

Application for mapping keys from HID (Human Interface Device) keyboard to standard keys using WebHID API.

## 📋 Description

This application enables:
- Connection to HID keyboard via WebHID API
- Reading input reports from HID keyboard
- Mapping keys from HID keyboard to specific standard keys
- Monitoring and displaying all inputs from HID device

## 🌐 Browser Support

WebHID API is currently supported in:
- **Chrome/Edge 89+** (recommended)
- **Opera 76+**

⚠️ **Note:** WebHID API is not supported in Firefox and Safari.

## 🚀 How to Use

### 1. Open application

Open `index.html` in a supported browser (Chrome/Edge).

### 2. Connect HID keyboard

1. Click the **"Connect Keyboard"** button
2. Browser will show a dialog for selecting HID devices
3. Select your HID keyboard and click **"Connect"**

### 3. Create mapping

1. **Source (HID Key Code):**
   - Click in the "Source" field
   - Press a key on the **HID keyboard** that you want to map
   - Application will automatically capture HID key code

2. **Target (Standard Key):**
   - Click in the "Target" field
   - Press a key on a **regular keyboard** that you want to map to
   - Application will automatically capture standard key code

3. **Add mapping:**
   - Click the **"Add Mapping"** button
   - Mapping will be saved and active

### 4. Monitoring

- Application automatically displays all inputs from HID keyboard
- You can disable monitoring by unchecking the checkbox
- Log displays:
  - **HID:** Original input from HID keyboard
  - **Mapped:** Mapped input (when mapping is used)
  - **System:** System messages (connection, disconnection, etc.)

## 🔧 Technical Details

### HID Input Report Structure

HID keyboards send input reports with the following structure:
- **Byte 0:** Modifier keys (Ctrl, Shift, Alt, etc.)
- **Byte 1:** Reserved
- **Bytes 2-7:** Key codes (maximum 6 keys simultaneously)

### Mapping

Mappings are saved in `localStorage` and automatically loaded on next application open.

### Key Codes

- **HID Key Codes:** Scan codes that HID keyboard sends (usually 0x04-0xE7 according to HID Usage Tables)
- **Standard Key Codes:** JavaScript key codes that browser uses

## 📁 Project Structure

```
keyboard/
├── index.html          # HTML structure of application
├── styles.css          # CSS styles
├── keyboard-mapper.js  # Main JavaScript logic
└── README.md          # Documentation
```

## 🛠️ Development

### Local development

1. Clone or download the project
2. Open `index.html` in Chrome/Edge browser
3. Application works directly without need for a server

### Advanced options

- Add more filters for HID devices in `connectDevice()` method
- Extend mapping to support modifier keys (Ctrl, Shift, Alt)
- Add export/import mappings

## ⚠️ Security

WebHID API requires user interaction (user gesture) to connect to devices. This is a security measure so malicious websites cannot automatically access HID devices.

## 📚 References

- [WebHID API - MDN Documentation](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API)
- [HID Usage Tables](https://usb.org/sites/default/files/documents/hut1_12v2.pdf)

## 📝 License

This project is created for educational purposes. Feel free to make PR's
