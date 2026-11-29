/**
 * Text the app needs outside a component: the 3D view's (the scene can't localize
 * itself, ADR 0001) and its states. Call after the locale is set.
 */
import { msg, str } from '@lit/localize';
import { ROOM_LENGTH_M, roomScale, type ArSize } from '../core/ar.ts';
import type { ModelEntry } from '../core/models.ts';
import type { SmallBodyClass } from '../core/objects.ts';
import { currentLocale } from '../i18n/localization.ts';
import { formatMetres } from './format.ts';
import type { View } from './view-tools.ts';

/** What the 3D canvas shows, for screen readers. */
export const sceneLabel = () =>
  msg('El Sol y los planetas en 3D. Arrastrá para girar, pellizcá o usá la rueda para acercarte.', {
    id: 'scene-label',
  });

/** While three.js starts. */
export const sceneLoading = () => msg('Preparando la vista 3D…', { id: 'scene-loading' });

/** When the 3D view can't start on this device: the 2D map stands in. */
export const sceneFailed = () =>
  msg('Este dispositivo no pudo mostrar la vista 3D. Seguí con el mapa en 2D.', {
    id: 'scene-failed',
  });

/** When the positions couldn't be loaded, said over the 3D view (the map says it itself). */
export const dataFailed = () =>
  msg('No pudimos cargar las posiciones. Probá de nuevo en un rato.', { id: 'data-failed' });

/** What the scale tool has just switched to, said briefly. */
export function scaleNote(view: View, trueScale: boolean): string {
  if (view === 'map') {
    return trueScale
      ? msg('Distancias reales', { id: 'map-scale-linear-note' })
      : msg('Distancias en escala logarítmica', { id: 'map-scale-log-note' });
  }
  return trueScale
    ? msg('Tamaños reales: casi todo es espacio vacío', { id: 'scene-scale-true-note' })
    : msg('Planetas agrandados para que se vean', { id: 'scene-scale-enlarged-note' });
}

/** "Close", for buttons the shell draws outside its components (the AR overlay). */
export const closeLabel = (): string => msg('Cerrar', { id: 'close' });

/**
 * What each AR size will look like, for the card and the AR viewer's title: the room
 * size's scale ("1 m · escala 1:109"), the real size's dimensions ("109 × 73 m, 20 m de
 * alto"), so nobody is surprised by a 109 m station in the living room.
 */
export function arSizeNotes(
  model: Pick<ModelEntry, 'lengthM' | 'dimensionsM'>,
): Record<ArSize, string> {
  const locale = currentLocale();
  const m = (metres: number) => formatMetres(metres, locale);
  const [across, up, deep] = model.dimensionsM;
  const [long, wide, tall] = [m(Math.max(across, deep)), m(Math.min(across, deep)), m(up)];
  return {
    room: arRoomNote(model.lengthM),
    real: msg(str`${long} × ${wide} m, ${tall} m de alto`, { id: 'ar-real-note' }),
  };
}

/** What to expect of the 1 m size of something `lengthM` long: "1 m · escala 1:20". */
export function arRoomNote(lengthM: number): string {
  const room = formatMetres(ROOM_LENGTH_M, currentLocale());
  const scale = new Intl.NumberFormat(currentLocale()).format(roomScale(lengthM));
  return msg(str`${room} m · escala 1:${scale}`, { id: 'ar-room-note' });
}

/** When an AR file isn't on the phone and there's no connection to fetch it. */
export const arOffline = (): string =>
  msg('Sin conexión: este modelo todavía no está guardado en el teléfono.', { id: 'ar-offline' });

/** After the app has reloaded itself into a new version (ADR 0018), with that version. */
export const appUpdated = (version: string): string =>
  msg(str`Apsis se actualizó · v${version}`, { id: 'app-updated' });

/** What a small body is, in the language showing: a dwarf planet, an asteroid… */
export function smallBodyClass(kind: SmallBodyClass): string {
  const labels: Record<SmallBodyClass, () => string> = {
    'dwarf-planet': () => msg('Planeta enano', { id: 'type-dwarf-planet' }),
    asteroid: () => msg('Asteroide', { id: 'type-asteroid' }),
    comet: () => msg('Cometa', { id: 'type-comet' }),
    'kuiper-belt': () => msg('Objeto del cinturón de Kuiper', { id: 'type-kuiper-belt' }),
  };
  return labels[kind]();
}
