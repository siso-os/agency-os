// origin: siso build. Agency files arranged in four folders: contracts, films, brand, and made to order.
import { GROUNDS } from '@siso-blocks/bos'
import type { Folder, Held, Kept } from '../../base/model.ts'
import type { Agency } from './open.ts'

const MINUTE = 60_000
const ground = (name: string) => GROUNDS.find((one) => one.name === name)!.url
const drawing = (from: string, to: string, shape: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/>${shape}</svg>`)}`

export function filesOf({ at, now, t, media }: Agency): Held {
  const past = (days: number, hour: number, minute = 0) => Math.min(now - MINUTE, at(days, hour, minute))
  const film = (name: string) => media(`studio/${name}`) || undefined
  const pic = (name: string, fallback: string) => media(`studio/${name}`) || ground(fallback)

  const folder: Folder[] = [
    { id: 'ag-folder-contracts', name: t('Contracts', 'Hợp đồng'), parent: null, tone: 'info' },
    { id: 'ag-folder-films', name: t('Films', 'Phim và clip'), parent: null, tone: 'action' },
    { id: 'ag-folder-brand', name: t('Brand', 'Nhận diện'), parent: null, tone: 'warn' },
    { id: 'ag-folder-bespoke', name: t('Made to order', 'Đặt làm riêng'), parent: null, tone: 'ok' },
  ]

  const file: Kept[] = [
    // Contracts (4)
    {
      id: 'ag-file-c1',
      name: t('Standard artist agreement.pdf', 'Hop dong nghe si mau.pdf'),
      folder: 'ag-folder-contracts',
      type: 'application/pdf',
      size: 284_000,
      by: 'bruno',
      at: past(-18, 11),
    },
    {
      id: 'ag-file-c2',
      name: t('Larkfield spring film licence.pdf', 'Giay phep phim mua xuan Larkfield.pdf'),
      folder: 'ag-folder-contracts',
      type: 'application/pdf',
      size: 412_000,
      by: 'bruno',
      at: past(-4, 15, 20),
      star: true,
    },
    {
      id: 'ag-file-c3',
      name: t('Lantern Yard studio lease.pdf', 'Hop dong thue phong quay Lantern Yard.pdf'),
      folder: 'ag-folder-contracts',
      type: 'application/pdf',
      size: 1_480_000,
      by: 'iris',
      at: past(-32, 10),
    },
    {
      id: 'ag-file-c4',
      name: t('Partner split schedule.xlsx', 'Bang ty le chia doi tac.xlsx'),
      folder: 'ag-folder-contracts',
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: 46_200,
      by: 'bruno',
      at: past(-7, 16, 10),
    },

    // Films (4)
    {
      id: 'ag-file-f1',
      name: t('Lantern Yard soundcheck v2.mp4', 'Kiem tra am thanh Lantern Yard v2.mp4'),
      folder: 'ag-folder-films',
      type: 'video/mp4',
      size: 18_400_000,
      by: 'hugo',
      at: past(-1, 16, 15),
      ...(film('lantern-2.mp4') ? { url: film('lantern-2.mp4') } : {}),
    },
    {
      id: 'ag-file-f2',
      name: t('Evening lights cut.mp4', 'Ban dung anh den buoi toi.mp4'),
      folder: 'ag-folder-films',
      type: 'video/mp4',
      size: 14_200_000,
      by: 'hugo',
      at: past(0, 9, 10),
      ...(film('evening-2.mp4') ? { url: film('evening-2.mp4') } : {}),
    },
    {
      id: 'ag-file-f3',
      name: t('Friday warm-up acoustic.mp4', 'Khoi dong acoustic thu Sau.mp4'),
      folder: 'ag-folder-films',
      type: 'video/mp4',
      size: 11_600_000,
      by: 'clara',
      at: past(-3, 18, 30),
      ...(film('acoustic.mp4') ? { url: film('acoustic.mp4') } : {}),
    },
    {
      id: 'ag-file-f4',
      name: t('Stage lighting walkthrough.mp4', 'Bo tri den san khau.mp4'),
      folder: 'ag-folder-films',
      type: 'video/mp4',
      size: 16_900_000,
      by: 'elsa',
      at: past(-5, 17, 5),
      ...(film('lights.mp4') ? { url: film('lights.mp4') } : {}),
    },

    // Brand (4)
    {
      id: 'ag-file-b1',
      name: t('Paper Moon mark, dark.svg', 'Bieu tuong Paper Moon, nen toi.svg'),
      folder: 'ag-folder-brand',
      type: 'image/svg+xml',
      size: 4_100,
      by: 'iris',
      at: past(-26, 10),
      star: true,
      url: drawing('#182238', '#0c1220', '<circle cx="200" cy="150" r="68" fill="#f5e6c8"/><circle cx="226" cy="136" r="56" fill="#141d30"/>'),
    },
    {
      id: 'ag-file-b2',
      name: t('House colours and type.svg', 'Bang mau va chu Paper Moon.svg'),
      folder: 'ag-folder-brand',
      type: 'image/svg+xml',
      size: 3_400,
      by: 'clara',
      at: past(-25, 14),
      url: drawing('#f6f1e8', '#e8dfd0', '<circle cx="115" cy="150" r="52" fill="#1b2b4b"/><circle cx="200" cy="150" r="52" fill="#c96b3b" fill-opacity=".92"/><circle cx="285" cy="150" r="52" fill="#3a6b5c" fill-opacity=".92"/>'),
    },
    {
      id: 'ag-file-b3',
      name: t('Winter show poster.webp', 'Ap phich dem dien mua dong.webp'),
      folder: 'ag-folder-brand',
      type: 'image/webp',
      size: 620_000,
      by: 'leila',
      at: past(-2, 13, 45),
      url: pic('poster.webp', 'sound studio'),
    },
    {
      id: 'ag-file-b4',
      name: t('Studio 2 press photo.webp', 'Anh bao chi Phong quay 2.webp'),
      folder: 'ag-folder-brand',
      type: 'image/webp',
      size: 840_000,
      by: 'elsa',
      at: past(-6, 12, 30),
      url: pic('set.webp', 'harbour'),
    },
  ]

  return { folder, file }
}
