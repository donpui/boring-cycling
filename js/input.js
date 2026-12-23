export const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    space: false,
};

const KEY_MAP = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    Space: 'space',
};

export function clearInput() {
    for (const key of Object.keys(keys)) keys[key] = false;
    document.querySelectorAll('.control-btn.is-pressed').forEach(button => button.classList.remove('is-pressed'));
}

export function initInput(onStart, onPause) {
    const handleKeyDown = (event) => {
        if (event.target.closest?.('input, textarea, [contenteditable], form') ||
            (event.code === 'Space' && event.target.closest?.('button:not([data-control])'))) return;
        if (document.querySelector('dialog[open]')) return;
        if (event.code === 'KeyP' || event.code === 'Escape') {
            if (!event.repeat) onPause();
            return;
        }
        const key = KEY_MAP[event.code];
        if (!key) return;
        event.preventDefault();

        if (!event.repeat) onStart();
        keys[key] = true;
    };

    const handleKeyUp = (event) => {
        const key = KEY_MAP[event.code];
        if (!key) return;
        event.preventDefault();
        keys[key] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearInput);

    setupButtonControls(onStart);
}

function setupButtonControls(onStart) {
    const buttons = document.querySelectorAll('[data-control]');

    buttons.forEach((button) => {
        const control = button.dataset.control;
        if (!control) return;

        const press = (event) => {
            event.preventDefault();
            onStart();
            keys[control] = true;
            button.classList.add('is-pressed');
        };

        const release = (event) => {
            event.preventDefault();
            keys[control] = false;
            button.classList.remove('is-pressed');
        };

        button.addEventListener('pointerdown', press);
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('pointerleave', release);
        button.addEventListener('blur', release);
    });
}
