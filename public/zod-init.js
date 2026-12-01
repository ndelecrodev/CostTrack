// Runs before any module. The CSP forbids eval; zod would otherwise probe for it when its schemas
// are created and log a violation. zod reads this object as its global config (jitless = no eval).
// If a zod upgrade renames it, the CSP end-to-end test fails and points here.
globalThis.__zod_globalConfig = Object.assign(globalThis.__zod_globalConfig || {}, { jitless: true })
