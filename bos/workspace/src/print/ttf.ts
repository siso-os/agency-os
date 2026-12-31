// origin: siso build. The letters of a paper, whole: a file takes out of them what it uses, so a name in Vietnamese or Polish stands right on
// every machine. Loaded with the first paper and never before. Inside the code, so a server, a worker and a page find them the same way.
/// <reference path="../base/raw.d.ts" />
import plain from '@expo-google-fonts/be-vietnam-pro/400Regular/BeVietnamPro_400Regular.ttf?inline'
import slant from '@expo-google-fonts/be-vietnam-pro/400Regular_Italic/BeVietnamPro_400Regular_Italic.ttf?inline'
import bold from '@expo-google-fonts/be-vietnam-pro/600SemiBold/BeVietnamPro_600SemiBold.ttf?inline'
import { openFace, type Faces, type Letters } from './face.ts'
import { bytesOf } from './pictures.ts'

const bytes = (data: string) => bytesOf(data.slice(data.indexOf(',') + 1))
export const letters: Letters = { plain: bytes(plain), bold: bytes(bold), slant: bytes(slant) }
export const faces: Faces = { plain: openFace(letters.plain), bold: openFace(letters.bold), slant: openFace(letters.slant) }
