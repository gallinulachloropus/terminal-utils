"use strict";
// "Privacy and cookie settings" in the footer. Google's consent message (set
// up in AdSense under Privacy & messaging, and loaded by the AdSense script)
// asks visitors in the EEA, UK and Switzerland for consent to ad and analytics
// cookies. This link lets them reopen it and change their choice. It stays
// hidden where the message doesn't apply, and until the message has loaded.
const page = window;
const button = document.querySelector('#privacy-settings');
if (button) {
    page.googlefc ??= {};
    page.googlefc.callbackQueue ??= [];
    page.googlefc.callbackQueue.push({
        CONSENT_API_READY: () => {
            page.__tcfapi?.('addEventListener', 2, (data, success) => {
                if (success)
                    button.hidden = !data.gdprApplies;
            });
        },
    });
    button.addEventListener('click', () => page.googlefc?.showRevocationMessage?.());
}
//# sourceMappingURL=consent.js.map