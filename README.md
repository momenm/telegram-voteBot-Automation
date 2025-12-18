# Telegram Automation Bot Extension

A Chrome extension to automate sending messages and creating polls on Telegram Web (K version).

## Features

- **Automated Messaging**: Send messages to multiple channels/chats automatically.
- **Poll Creation**: Create polls with customizable options and titles.
- **Date Placeholder**: Supports `{{eventDate}}` placeholder in poll titles.
- **Configurable**: Easy configuration via `config.js` or the popup interface.

## Installation

1.  **Clone or Download**: Clone this repository to your local machine.
    ```bash
    git clone https://github.com/yourusername/telegram-bot-extension.git
    ```
2.  **Open Extensions Management**:
    - Open Chrome (or Edge/Brave).
    - Go to `chrome://extensions/`.
3.  **Enable Developer Mode**:
    - Toggle the "Developer mode" switch in the top right corner.
4.  **Load Unpacked**:
    - Click "Load unpacked" button.
    - Select the directory where you cloned/downloaded this extension.

## Usage

1.  **Navigate to Telegram Web**: Go to [https://web.telegram.org/k/](https://web.telegram.org/k/).
2.  **Login**: Log in to your Telegram account.
3.  **Open Extension**: Click the extension icon in your toolbar.
4.  **Configure**:
    - You can set the target channels/groups config.
    - Set the poll title and options.
5.  **Start Default Action**: Click "Start Default" to run the automation configured in `config.js`.

## Configuration

You can modify the default behavior in `config.js`:

```javascript
const APP_CONFIG = {
    channels: [
        // Add your channel names or IDs here
        // 'MyChannel',
    ],
    messageInputSelector: 'div.input-message-input',
    pollTitle: 'Your Poll Title Here',
    pollOptions: [
        'Option 1',
        'Option 2',
    ]
};
```

## Permissions

- `activeTab`: To interact with the current Telegram Web tab.
- `scripting`: To execute automation scripts on the page.
- `storage`: To save your preferences.
- Host: `https://web.telegram.org/*`

## License

MIT
