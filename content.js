// import { CONFIG } from "./config";  <-- removed to use global CONFIG loaded via injection

console.log('Content script loaded (v8)'); // Version bump

let isRunning = false;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'ping') {
        sendResponse('pong');
    } else if (request.action === 'start_automation') {
        console.log('Received automation request with date:', request.eventDate, 'channel:', request.channelName);
        isRunning = true;
        runAutomation(request.eventDate, request.channelName);
    } else if (request.action === 'stop_automation') {
        console.log('Received stop request');
        isRunning = false;
    }
});

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function simulateTyping(element, text, shouldPressEnter = true) {
    element.focus();

    // Telegram Web K likely uses a contenteditable div. 
    // We need to set the text and trigger input events to notify the framework (likely React/Vue/etc).

    if (element.tagName === 'INPUT') {
        element.value = text;
    } else {
        element.innerText = text;
    }

    element.dispatchEvent(new Event('input', { bubbles: true }));
    await delay(100);
    element.dispatchEvent(new Event('change', { bubbles: true }));
    await delay(100);

    if (shouldPressEnter) {
        // Simulate Enter key
        const enterEvent = new KeyboardEvent('keydown', {
            bubbles: true,
            cancelable: true,
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13
        });
        element.dispatchEvent(enterEvent);

        // Sometimes keyup is also needed
        const enterUpEvent = new KeyboardEvent('keyup', {
            bubbles: true,
            cancelable: true,
            key: 'Enter',
            code: 'Enter',
            keyCode: 13,
            which: 13
        });
        element.dispatchEvent(enterUpEvent);
    }
}

function reportStatus(message) {
    // Send status update to popup. Catch errors in case popup is closed.
    chrome.runtime.sendMessage({ action: 'status_update', message: message }).catch(() => {
        // Popup is likely closed, ignore error.
    });
    console.log(`[Status] ${message}`);
}

/**
 * Generic helper to wait for a condition to be met using MutationObserver.
 * @param {Function} checkFn - A function that returns true if the condition is met.
 * @returns {Promise<void>}
 */
async function waitForCondition(checkFn) {
    return new Promise((resolve) => {
        if (checkFn()) {
            resolve();
            return;
        }

        const observer = new MutationObserver((mutations, obs) => {
            if (checkFn()) {
                obs.disconnect();
                resolve();
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
    });
}

/**
 * Waits for the user to login if not already logged in.
 */
async function waitForLogin() {
    console.log('Waiting for potential redirects...');
    await delay(3000); // Wait 3 seconds for redirect

    console.log('Checking login status...');

    if (!document.getElementById('auth-pages')) {
        reportStatus('User appears to be logged in. Proceeding...');
        return;
    }

    reportStatus('Login page detected. Waiting for user to log in...');

    await waitForCondition(() => !document.getElementById('auth-pages'));

    reportStatus('Login successful. Proceeding...');
}

async function sendMessage(message) {
    const inputElement = document.querySelector(APP_CONFIG.messageInputSelector);

    if (!inputElement) {
        console.error(`Could not find element: ${APP_CONFIG.messageInputSelector}`);
        alert(`Error: Could not find input box (${APP_CONFIG.messageInputSelector}). Make sure you are on the correct Telegram chat.`);
        throw new Error('FATAL_INPUT_MISSING');
    }

    reportStatus(`Sending: ${message}`);
    await simulateTyping(inputElement, message, true);

    // Wait between messages to avoid rate limiting or UI lag
    await delay(2000);
}

/**
 * Waits for the main chat input to be visible on the screen.
 */
async function waitForChatInput() {
    const chatInputSelector = 'div.chat-input-main';
    if (!document.querySelector(chatInputSelector)) {
        reportStatus('Waiting for chat input to appear...');
        await waitForCondition(() => document.querySelector(chatInputSelector));
    }
}

/**
 * Executes the sequence of messages defined in the configuration.
 * @param {string} eventDate - The date of the event to inject into messages.
 */
async function performMessageSequence(eventDate) {
    const stepList = [APP_CONFIG.pollDone, APP_CONFIG.pollStart, APP_CONFIG.pollType, APP_CONFIG.pollTitle, ...APP_CONFIG.pollOptions, APP_CONFIG.pollDone];
    const steps = stepList.map(step =>
        step.replace('{{eventDate}}', eventDate)
    );

    reportStatus('Starting automation sequence...');

    for (const message of steps) {
        if (!isRunning) return;

        try {
            await sendMessage(message);
        } catch (error) {
            if (error.message === 'FATAL_INPUT_MISSING') {
                return;
            }
            console.error('Error during automation step:', error);
            break;
        }
    }
}

/**
 * Waits for and clicks the 'Publish poll' button.
 */
async function publishPoll() {
    if (!isRunning) return;

    // Step 12: Click 'Publish poll' button
    reportStatus('Looking for Publish Poll button...');

    await waitForCondition(() => {
        const buttons = document.querySelectorAll('div.bubbles-group-last div.reply-markup button');
        for (const btn of buttons) {
            if (btn.innerText && btn.innerText.toLowerCase().includes('publish poll')) {
                reportStatus('Found Publish Poll button, clicking...');
                btn.click();
                return true;
            }
        }
        return false;
    });
}

/**
 * Forwards the poll to the specified channel.
 * @param {string} channelName - The name of the channel to forward to.
 */
async function forwardPollToChannel(channelName) {
    if (!isRunning) return;

    // Step 13: Send keystrokes and click popup link
    reportStatus('Step 13: Sending keystrokes and selecting from popup...');

    const popupSearchInputSelector = 'div.popup input.selector-search-input';
    let inputElement = null;

    await waitForCondition(() => {
        const el = document.querySelector(popupSearchInputSelector);
        if (el) {
            inputElement = el;
            return true;
        }
        return false;
    });

    if (inputElement) {
        await simulateTyping(inputElement, channelName, true);
        reportStatus('Waiting for popup...');

        // Wait loop to check cancellation during delay
        for (let i = 0; i < 30; i++) {
            if (!isRunning) return;
            await delay(100);
        }

        const channelLink = document.querySelector('div.popup a.chatlist-chat');
        if (channelLink) {
            console.log('Found chat link in popup, clicking...');
            channelLink.click();
        } else {
            console.warn('Chat link not found in popup');
        }
    } else {
        console.error('Input element not found for Step 13');
    }
}

/**
 * Confirms the inline bot result (the final step).
 */
async function confirmInlineBotResult() {
    if (!isRunning) return;

    // Step 14: Click inline helper result
    reportStatus('Step 14: Waiting for inline helper result...');

    await waitForCondition(() => {
        const inlineHelper = document.querySelector('div.inline-helper-results>div:first-child');
        if (inlineHelper) {
            reportStatus('Found inline helper result, clicking...');
            inlineHelper.click();
            return true;
        }
        return false;
    });
}


async function runAutomation(eventDate, channelName) {
    await waitForLogin();

    await waitForChatInput();

    // Default to the first channel in config if undefined
    if (!channelName && APP_CONFIG.channels && APP_CONFIG.channels.length > 0) {
        channelName = APP_CONFIG.channels[0];
    }

    await performMessageSequence(eventDate);
    await delay(3000);
    await publishPoll();

    await forwardPollToChannel(channelName);

    await confirmInlineBotResult();

    reportStatus('Automation complete.');
    chrome.runtime.sendMessage({ action: 'automation_complete' }).catch(() => { });
}
