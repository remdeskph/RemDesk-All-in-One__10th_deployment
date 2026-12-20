export class StoreError extends Error { constructor(kind, status) { super(kind); this.kind = kind; this.status = status; } }
