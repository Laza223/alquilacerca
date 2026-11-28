import { describe, expect, it } from "vitest";
import { detectInAppBrowser } from "@/lib/in-app-browser";

const USER_AGENTS = {
  instagramAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36 Instagram 360.0.0.52.192 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546E; a54x; s5e8835; es_AR; 674117118)",
  instagramIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.1.0.25.100 (iPhone14,7; iOS 18_1; es_AR; es; scale=3.00; 1170x2532; 659212387)",
  facebookAndroid:
    "Mozilla/5.0 (Linux; Android 13; moto g54 5G Build/T1TDS33.60-30-1-5; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.107 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]",
  facebookIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/485.0.0.43.109;FBBV/659847562;FBDV/iPhone15,3;FBMD/iPhone;FBSN/iOS;FBSV/17.6.1;FBSS/3;FBID/phone;FBLC/es_LA;FBOP/5;FBRV/662143580]",
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  safariIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  chromeDesktop:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectInAppBrowser", () => {
  it("detecta Instagram en Android y en iPhone", () => {
    expect(detectInAppBrowser(USER_AGENTS.instagramAndroid)).toBe("instagram");
    expect(detectInAppBrowser(USER_AGENTS.instagramIphone)).toBe("instagram");
  });

  it("detecta Facebook en Android y en iPhone", () => {
    expect(detectInAppBrowser(USER_AGENTS.facebookAndroid)).toBe("facebook");
    expect(detectInAppBrowser(USER_AGENTS.facebookIphone)).toBe("facebook");
  });

  it("no confunde navegadores comunes", () => {
    expect(detectInAppBrowser(USER_AGENTS.chromeAndroid)).toBeNull();
    expect(detectInAppBrowser(USER_AGENTS.safariIphone)).toBeNull();
    expect(detectInAppBrowser(USER_AGENTS.chromeDesktop)).toBeNull();
    expect(detectInAppBrowser("")).toBeNull();
    expect(detectInAppBrowser(null)).toBeNull();
  });
});
