import { CHROME_STORE_URL } from "src/lib/extension-store";

export type ExtensionProvider = "linkedin" | "indeed" | "naukri" | "upwork";

export type ExtensionProviderConfig = {
  provider: ExtensionProvider;
  code: string;
  displayName: string;
  shortLabel: string;
  rootDir: string;
  sourceKey: string;
  zipPrefix: string;
  storeUrl: string | null;
};

const EXTENSION_PROVIDERS: Record<ExtensionProvider, ExtensionProviderConfig> = {
  linkedin: {
    provider: "linkedin",
    code: "li",
    displayName: "AutoApply CV LinkedIn Copilot",
    shortLabel: "LinkedIn",
    rootDir: "CareerPilotLinkedInExtension",
    sourceKey: "linkedin_extension",
    zipPrefix: "AutoApplyCVLinkedInExtensionVersion",
    storeUrl: CHROME_STORE_URL,
  },
  indeed: {
    provider: "indeed",
    code: "indeed",
    displayName: "AutoApply CV Indeed Copilot",
    shortLabel: "Indeed",
    rootDir: "CareerPilotIndeedExtension",
    sourceKey: "indeed_extension",
    zipPrefix: "AutoApplyCVIndeedExtensionVersion",
    storeUrl: null,
  },
  // Naukri runs inside the same extension as LinkedIn (CareerPilotLinkedInExtension/src/naukri).
  naukri: {
    provider: "naukri",
    code: "naukri",
    displayName: "AutoApply CV Naukri Copilot",
    shortLabel: "Naukri",
    rootDir: "CareerPilotLinkedInExtension",
    sourceKey: "naukri_extension",
    zipPrefix: "AutoApplyCVLinkedInExtensionVersion",
    storeUrl: CHROME_STORE_URL,
  },
  // Upwork also runs inside the same extension (CareerPilotLinkedInExtension/src/upwork).
  upwork: {
    provider: "upwork",
    code: "upwork",
    displayName: "AutoApply CV Upwork Proposal Copilot",
    shortLabel: "Upwork",
    rootDir: "CareerPilotLinkedInExtension",
    sourceKey: "upwork_extension",
    zipPrefix: "AutoApplyCVLinkedInExtensionVersion",
    storeUrl: CHROME_STORE_URL,
  },
};

export const HR_OUTREACH_EXTENSION_STORE_URL =
  "https://chromewebstore.google.com/detail/cilkgachncgahbonpdcfjmjifingpnah";

export function getExtensionStoreUrl(provider: unknown, fallback: ExtensionProvider = "linkedin"): string | null {
  return getExtensionProviderConfig(provider, fallback).storeUrl;
}

export function normalizeExtensionProvider(
  value: unknown,
  fallback: ExtensionProvider = "linkedin",
): ExtensionProvider {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "indeed" || raw === "id" || raw === "in") return "indeed";
  if (raw === "naukri" || raw === "nk") return "naukri";
  if (raw === "upwork" || raw === "uw") return "upwork";
  if (raw === "linkedin" || raw === "li") return "linkedin";
  return fallback;
}

export function getExtensionProviderConfig(
  provider: unknown,
  fallback: ExtensionProvider = "linkedin",
): ExtensionProviderConfig {
  return EXTENSION_PROVIDERS[normalizeExtensionProvider(provider, fallback)];
}

export function listExtensionProviderConfigs(): ExtensionProviderConfig[] {
  return Object.values(EXTENSION_PROVIDERS);
}

export function extensionIdempotencyPrefix(provider: unknown): string {
  return `ext:${getExtensionProviderConfig(provider).code}:`;
}

export function extensionSourceKey(provider: unknown): string {
  return getExtensionProviderConfig(provider).sourceKey;
}
