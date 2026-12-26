// The published SDK's browser UMD entry requires self before module evaluation.
Object.assign(globalThis, { self: globalThis });
