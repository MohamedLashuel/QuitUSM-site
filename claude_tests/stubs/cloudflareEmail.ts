/** Stand-in for the Workers runtime's `cloudflare:email` module when testing the Worker in Node. */
export class EmailMessage {
  constructor(
    readonly from: string,
    readonly to: string,
    readonly raw: string,
  ) {}
}
