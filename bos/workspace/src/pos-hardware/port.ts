// The way from the page to a receipt printer without a driver: USB, a serial line, or Bluetooth. The browser asks the person once which printer it
// is and remembers it. Safari has none of the three; there the paper goes through the ordinary print window.
export type PortKind = 'usb' | 'serial' | 'bluetooth'
export interface PrinterPort { readonly kind: PortKind; readonly name: string; /** `speed`: of a serial cable, and it has to be the printer's own. */ write(bytes: Uint8Array, how?: { speed?: number }): Promise<void> }
/** Why nothing came out. The page says it in the words of whoever stands there; what the browser said itself is English, and stays in `message`. */
export type PortWhy = 'unfit' | 'busy' | 'stopped' | 'lost'
class PortError extends Error { readonly why: PortWhy; constructor(why: PortWhy, cause?: unknown) { super(cause instanceof Error ? cause.message : why, { cause }); this.why = why } }
/** One step on the way to the printer, and what it means when it fails. A device that is not there any more says so by itself. */
const step = async <T>(does: Promise<T>, why: PortWhy): Promise<T> => { try { return await does } catch (error) { throw new PortError((error as { name?: string } | undefined)?.name === 'NotFoundError' ? 'lost' : why, error) } }

interface UsbEndpoint { endpointNumber: number; direction: 'in' | 'out'; type: string }
interface UsbInterface { interfaceNumber: number; claimed: boolean; alternates: { interfaceClass: number; endpoints: UsbEndpoint[] }[] }
interface UsbDevice { productName?: string; opened: boolean; configuration: { interfaces: UsbInterface[] } | null; open(): Promise<void>; close(): Promise<void>; selectConfiguration(n: number): Promise<void>; claimInterface(n: number): Promise<void>; releaseInterface(n: number): Promise<void>; transferOut(endpoint: number, data: BufferSource): Promise<{ status?: string }> }
interface SerialPort { readable: unknown; writable: { getWriter(): { write(bytes: Uint8Array): Promise<void>; close(): Promise<void>; releaseLock(): void } } | null; open(how: { baudRate: number }): Promise<void>; close(): Promise<void> }
interface GattCharacteristic { properties: { write: boolean; writeWithoutResponse: boolean }; writeValueWithResponse(bytes: BufferSource): Promise<void>; writeValueWithoutResponse(bytes: BufferSource): Promise<void> }
interface BluetoothDevice { name?: string; gatt?: { connected: boolean; connect(): Promise<{ getPrimaryServices(): Promise<{ getCharacteristics(): Promise<GattCharacteristic[]> }[]> }>; disconnect(): void } }
export interface Hardware {
  usb?: { getDevices(): Promise<UsbDevice[]>; requestDevice(how: { filters: { classCode: number }[] }): Promise<UsbDevice> }
  serial?: { getPorts(): Promise<SerialPort[]>; requestPort(): Promise<SerialPort> }
  bluetooth?: { requestDevice(how: { filters: { services: number[] }[]; optionalServices?: number[] }): Promise<BluetoothDevice> }
}
const PRINTER = 7
/** The services receipt printers put their one writable line on. */
const LINES = [0x18f0, 0xff00, 0xffe0]
const USB_PIECE = 4096, AIR_PIECE = 180

export const portsHere = (at: Hardware): PortKind[] => (['usb', 'bluetooth', 'serial'] as const).filter((one) => !!at[one])

const usb = (device: UsbDevice): PrinterPort => ({
  kind: 'usb', name: device.productName ?? 'USB',
  async write(bytes) {
    if (!device.opened) await step(device.open(), 'busy')
    let taken: number | undefined
    try {
      if (!device.configuration) await step(device.selectConfiguration(1), 'busy')
      const line = device.configuration!.interfaces.flatMap((one) => one.alternates.filter((each) => each.interfaceClass === PRINTER).map((each) => ({ n: one.interfaceNumber, out: each.endpoints.find((end) => end.direction === 'out' && end.type === 'bulk')?.endpointNumber }))).find((one) => one.out !== undefined)
      if (!line) throw new PortError('unfit')
      await step(device.claimInterface(line.n), 'busy'); taken = line.n
      for (let at = 0; at < bytes.length; at += USB_PIECE) { const { status } = await step(device.transferOut(line.out!, bytes.slice(at, at + USB_PIECE)), 'stopped'); if (status && status !== 'ok') throw new PortError('stopped', new Error(`Printer said ${status}`)) }
    } finally { if (taken !== undefined) await device.releaseInterface(taken).catch(() => {}); await device.close().catch(() => {}) }
  },
})
const serial = (port: SerialPort): PrinterPort => ({
  kind: 'serial', name: 'Serial',
  async write(bytes, how) {
    await step(port.open({ baudRate: how?.speed ?? 9600 }), 'busy')
    // Closing the port throws away what the cable has not carried yet, and at 9600 that is the end of the receipt. Closing the writer first waits for it.
    try { const out = port.writable!.getWriter(); try { await step(out.write(bytes), 'lost'); await step(out.close(), 'lost') } finally { out.releaseLock() } } finally { await port.close().catch(() => {}) }
  },
})
const bluetooth = (device: BluetoothDevice): PrinterPort => ({
  kind: 'bluetooth', name: device.name ?? 'Bluetooth',
  async write(bytes) {
    const line = await step(device.gatt!.connect(), 'lost')
    try {
      let out: GattCharacteristic | undefined
      for (const one of await step(line.getPrimaryServices(), 'lost')) out ??= (await step(one.getCharacteristics(), 'lost')).find((each) => each.properties.write || each.properties.writeWithoutResponse)
      if (!out) throw new PortError('unfit')
      for (let at = 0; at < bytes.length; at += AIR_PIECE) { const piece = bytes.slice(at, at + AIR_PIECE); await step(out.properties.write ? out.writeValueWithResponse(piece) : out.writeValueWithoutResponse(piece), 'lost') }
    } finally { device.gatt!.disconnect() }
  },
})

/** Asks which printer it is. Only on a press: the browser shows its own list. */
export async function pickPort(kind: PortKind, at: Hardware): Promise<PrinterPort> {
  if (kind === 'usb') return usb(await at.usb!.requestDevice({ filters: [{ classCode: PRINTER }] }))
  if (kind === 'serial') return serial(await at.serial!.requestPort())
  return bluetooth(await at.bluetooth!.requestDevice({ filters: LINES.map((one) => ({ services: [one] })), optionalServices: LINES }))
}
/** One it was allowed to use before. Bluetooth is asked for anew after the page was loaded again. */
export async function knownPort(at: Hardware): Promise<PrinterPort | undefined> {
  const wired = (await at.usb?.getDevices().catch(() => []))?.[0]; if (wired) return usb(wired)
  const line = (await at.serial?.getPorts().catch(() => []))?.[0]; return line ? serial(line) : undefined
}
