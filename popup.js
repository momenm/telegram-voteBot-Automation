const startBtn = document.getElementById('startBtn');
const eventDateInput = document.getElementById('eventDate');
const statusDiv = document.getElementById('status');

let isRunning = false; // Track local state for UI purposes

// Combobox Elements
const channelInput = document.getElementById('channelInput');
const channelDropdown = document.getElementById('channelDropdown');
const toggleDropdownBtn = document.getElementById('toggleDropdownBtn');
const addChannelBtn = document.getElementById('addChannelBtn');

let allChannels = [];
let customChannels = [];

// Icons
const DELETE_ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" height="18" viewBox="0 0 24 24" width="18" fill="currentColor"><path d="M0 0h24v24H0V0z" fill="none"/><path d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7z"/></svg>';

async function loadData() {
    const defaultChannels = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.channels) ? APP_CONFIG.channels : [];

    // Load custom channels from storage
    const result = await chrome.storage.local.get('customChannels');
    customChannels = result.customChannels || [];

    // Combine: Custom first, then defaults
    allChannels = [...new Set([...customChannels, ...defaultChannels])];
}

function renderDropdown(filterText = '') {
    channelDropdown.innerHTML = '';

    const filtered = allChannels.filter(c => c.toLowerCase().includes(filterText.toLowerCase()));

    if (filtered.length === 0) {
        if (filterText) {
            const noResultItem = document.createElement('div');
            noResultItem.className = 'combobox-item';
            noResultItem.style.color = '#888';
            noResultItem.textContent = 'No matching channels';
            channelDropdown.appendChild(noResultItem);
        }
    } else {
        filtered.forEach(channel => {
            const item = document.createElement('div');
            item.className = 'combobox-item';

            // Text span
            const textSpan = document.createElement('span');
            textSpan.textContent = channel;
            item.appendChild(textSpan);

            // Interaction: Select
            item.addEventListener('click', () => {
                selectChannel(channel);
            });

            // Delete icon for custom channels
            if (customChannels.includes(channel)) {
                const deleteBtn = document.createElement('button');
                deleteBtn.className = 'md-icon-btn danger';
                deleteBtn.title = 'Delete Channel';
                deleteBtn.innerHTML = DELETE_ICON_SVG;
                deleteBtn.onclick = (e) => {
                    e.stopPropagation(); // Prevent selection
                    deleteChannel(channel);
                };
                item.appendChild(deleteBtn);
            }

            channelDropdown.appendChild(item);
        });
    }
}

function selectChannel(channel) {
    channelInput.value = channel;
    closeDropdown();
    checkAddButtonVisibility();
}

async function addCurrentChannel() {
    const newChannel = channelInput.value.trim();
    if (!newChannel) return;

    // Reload state to be fresh
    const result = await chrome.storage.local.get('customChannels');
    let currentCustom = result.customChannels || [];

    if (!currentCustom.includes(newChannel) && !allChannels.includes(newChannel)) {
        currentCustom.unshift(newChannel); // Add to top
        await chrome.storage.local.set({ customChannels: currentCustom });

        await loadData(); // Reload data
        selectChannel(newChannel); // Select it
    } else {
        // Exists, just select it
        selectChannel(newChannel);
    }
}

async function deleteChannel(channel) {
    if (confirm(`Delete channel "${channel}"?`)) {
        const result = await chrome.storage.local.get('customChannels');
        let currentCustom = result.customChannels || [];

        currentCustom = currentCustom.filter(c => c !== channel);
        await chrome.storage.local.set({ customChannels: currentCustom }); // Update storage

        // Update local state and UI
        await loadData();
        renderDropdown(channelInput.value); // Re-render keeping filter

        // If deleted channel was selected, clear input? Or keep text?
        // Keep text so user can re-add if mistake, or see what happened.
    }
}

function openDropdown() {
    renderDropdown(channelInput.value);
    channelDropdown.classList.add('open');
}

function closeDropdown() {
    channelDropdown.classList.remove('open');
}

function checkAddButtonVisibility() {
    const text = channelInput.value.trim();
    // Show Add button if text is NOT in known channels and NOT empty
    if (text && !allChannels.includes(text)) {
        addChannelBtn.style.display = 'flex';
    } else {
        addChannelBtn.style.display = 'none';
    }
}

// Event Listeners

// Input: Typing
channelInput.addEventListener('input', () => {
    checkAddButtonVisibility();
    if (channelDropdown.classList.contains('open')) {
        renderDropdown(channelInput.value);
    } else {
        openDropdown();
    }
});

// Input: Focus (open dropdown)
channelInput.addEventListener('focus', openDropdown);

// Toggle Button
toggleDropdownBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (channelDropdown.classList.contains('open')) {
        closeDropdown();
    } else {
        channelInput.focus(); // Focus input effectively opens it via focus listener, but we can also force render
    }
});

// Add Button
addChannelBtn.addEventListener('click', addCurrentChannel);

// Enter key in Input
channelInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        if (addChannelBtn.style.display !== 'none') {
            addCurrentChannel(); // Add new
        } else {
            closeDropdown(); // It's strictly selection
        }
    }
});

// Close when clicking outside
document.addEventListener('click', (e) => {
    if (!e.target.closest('#channelCombobox') && !e.target.closest('.combobox-dropdown')) {
        closeDropdown();
    }
});


// Logic: Startup
(async function init() {
    await loadData();

    // Pre-select first channel if available
    if (allChannels.length > 0) {
        channelInput.value = allChannels[0];
    }
})();


// --- Automation Logic ---

startBtn.addEventListener('click', async () => {
    if (!isRunning) {
        await startAutomation();
    } else {
        await stopAutomation();
    }
});

async function startAutomation() {
    const rawDate = eventDateInput.value;
    const channelName = channelInput.value.trim();

    if (!rawDate) {
        statusDiv.textContent = 'Please select an Event Date.';
        statusDiv.style.color = '#d93025';
        return;
    }

    // Format date: YYYY-MM-DD -> "Wednesday, Dec 10"
    const [year, month, day] = rawDate.split('-').map(Number);
    const dateObj = new Date(year, month - 1, day);
    const dateOptions = { weekday: 'long', month: 'short', day: 'numeric' };
    const eventDate = dateObj.toLocaleDateString('en-US', dateOptions);

    if (!channelName) {
        statusDiv.textContent = 'Please select or enter a channel.';
        statusDiv.style.color = '#d93025';
        return;
    }

    statusDiv.textContent = 'Starting automation...';
    statusDiv.style.color = '#70757a';

    const targetUrl = 'https://web.telegram.org/k/#129782279';
    // Get the current active tab
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Navigate the current tab to the target URL
    await chrome.tabs.update(activeTab.id, { url: targetUrl });

    // Wait for tab to load
    await new Promise(resolve => {
        const listener = (tabId, changeInfo) => {
            if (tabId === activeTab.id && changeInfo.status === 'complete') {
                chrome.tabs.onUpdated.removeListener(listener);
                resolve();
            }
        };
        chrome.tabs.onUpdated.addListener(listener);
    });

    // Check if script is already injected
    let scriptInjected = false;
    try {
        const response = await chrome.tabs.sendMessage(activeTab.id, { action: 'ping' });
        if (response === 'pong') {
            scriptInjected = true;
            console.log('Script already injected.');
        }
    } catch (e) {
        // Script not injected
        console.log('Script not injected yet.');
    }

    if (!scriptInjected) {
        // Inject the content script
        try {
            await chrome.scripting.executeScript({
                target: { tabId: activeTab.id },
                files: ['config.js', 'content.js']
            });
        } catch (err) {
            console.error('Failed to inject script:', err);
            statusDiv.textContent = 'Error: ' + err.message;
            statusDiv.style.color = '#d93025';
            return;
        }
    }

    // Send the EventDate and ChannelName to the content script
    // We need to wait a bit for the script to initialize listener if newly injected
    setTimeout(() => {
        console.log('Sending start_automation', { eventDate, channelName });
        chrome.tabs.sendMessage(activeTab.id, {
            action: 'start_automation',
            eventDate: eventDate,
            channelName: channelName
        });
        // Update UI to running state
        isRunning = true;
        startBtn.textContent = 'Stop Automation';
        startBtn.classList.add('stop'); // Use CSS class
        statusDiv.textContent = 'Automation running...';
        statusDiv.style.color = '#188038'; // Google Green
    }, scriptInjected ? 100 : 2000);
}

async function stopAutomation() {
    const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Send stop message
    try {
        await chrome.tabs.sendMessage(activeTab.id, { action: 'stop_automation' });
        statusDiv.textContent = 'Automation stopped by user.';
        statusDiv.style.color = '#e37400';
    } catch (err) {
        console.error('Failed to send stop message:', err);
        statusDiv.textContent = 'Error stopping: ' + err.message;
    }

    // Reset UI
    isRunning = false;
    startBtn.textContent = 'Start Automation';
    startBtn.classList.remove('stop');
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'status_update') {
        const stepStatusDiv = document.getElementById('stepStatus');
        if (stepStatusDiv) {
            stepStatusDiv.textContent = request.message;
        }
    } else if (request.action === 'automation_complete') {
        isRunning = false;
        startBtn.textContent = 'Start Automation';
        startBtn.classList.remove('stop');
        statusDiv.textContent = 'Automation finished.';
        statusDiv.style.color = '#1a73e8';
    }
});
