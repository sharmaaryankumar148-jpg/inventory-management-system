/** Aisa error jiska message user ko dikhana safe hai. Baaki sab errors 500 ban jate hain. */
export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields; // optional: { price: 'Price must be ...' }
  }
}
