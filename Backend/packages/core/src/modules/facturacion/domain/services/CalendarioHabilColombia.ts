/**
 * Calendario de días hábiles de Colombia (hora legal de Bogotá, UTC-5 sin horario de verano).
 *
 * Festivos según la Ley 51 de 1983 ("Ley Emiliani"):
 * - Fijos: 1 ene, 1 may, 20 jul, 7 ago, 8 dic, 25 dic.
 * - Trasladables al lunes siguiente: 6 ene (Reyes), 19 mar (San José), 29 jun (San Pedro y San Pablo),
 *   15 ago (Asunción), 12 oct (Día de la Raza), 1 nov (Todos los Santos), 11 nov (Independencia de Cartagena).
 * - Dependientes de la Pascua: Jueves y Viernes Santo; y trasladados a lunes: Ascensión (+43 días),
 *   Corpus Christi (+64) y Sagrado Corazón (+71).
 */
const OFFSET_BOGOTA_MS = -5 * 60 * 60 * 1000;
const MS_DIA = 24 * 60 * 60 * 1000;

const cacheFestivos = new Map<number, Set<string>>();

function clave(anio: number, mes0: number, dia: number): string {
  return `${anio}-${String(mes0 + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Domingo de Pascua (algoritmo anónimo gregoriano / Meeus-Jones-Butcher). */
function domingoDePascua(anio: number): Date {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(anio, mes - 1, dia));
}

function siguienteLunes(fecha: Date): Date {
  const dow = fecha.getUTCDay();
  const delta = dow === 1 ? 0 : (8 - dow) % 7;
  return new Date(fecha.getTime() + delta * MS_DIA);
}

export class CalendarioHabilColombia {
  public static festivosDelAnio(anio: number): Set<string> {
    const enCache = cacheFestivos.get(anio);
    if (enCache) return enCache;

    const festivos = new Set<string>();
    const agregar = (d: Date) => festivos.add(clave(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

    // Fijos
    for (const [mes0, dia] of [[0, 1], [4, 1], [6, 20], [7, 7], [11, 8], [11, 25]]) {
      agregar(new Date(Date.UTC(anio, mes0, dia)));
    }
    // Trasladables al lunes (Ley Emiliani)
    for (const [mes0, dia] of [[0, 6], [2, 19], [5, 29], [7, 15], [9, 12], [10, 1], [10, 11]]) {
      agregar(siguienteLunes(new Date(Date.UTC(anio, mes0, dia))));
    }
    // Dependientes de la Pascua
    const pascua = domingoDePascua(anio).getTime();
    agregar(new Date(pascua - 3 * MS_DIA)); // Jueves Santo
    agregar(new Date(pascua - 2 * MS_DIA)); // Viernes Santo
    agregar(new Date(pascua + 43 * MS_DIA)); // Ascensión (lunes)
    agregar(new Date(pascua + 64 * MS_DIA)); // Corpus Christi (lunes)
    agregar(new Date(pascua + 71 * MS_DIA)); // Sagrado Corazón (lunes)

    cacheFestivos.set(anio, festivos);
    return festivos;
  }

  /** Convierte un instante a la fecha CALENDARIO de Bogotá (medianoche UTC del día local). */
  public static fechaLocalBogota(instante: Date): Date {
    const local = new Date(instante.getTime() + OFFSET_BOGOTA_MS);
    return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
  }

  /** `fechaLocal` debe venir de `fechaLocalBogota` (medianoche UTC del día local). */
  public static esDiaHabil(fechaLocal: Date): boolean {
    const dow = fechaLocal.getUTCDay();
    if (dow === 0 || dow === 6) return false;
    const festivos = CalendarioHabilColombia.festivosDelAnio(fechaLocal.getUTCFullYear());
    return !festivos.has(clave(fechaLocal.getUTCFullYear(), fechaLocal.getUTCMonth(), fechaLocal.getUTCDate()));
  }

  /** Días hábiles COMPLETOS transcurridos después del día de `inicio` hasta el día de `fin` (hora Bogotá). */
  public static contarDiasHabilesEntre(inicio: Date, fin: Date): number {
    if (fin.getTime() <= inicio.getTime()) return 0;
    const desde = CalendarioHabilColombia.fechaLocalBogota(inicio);
    const hasta = CalendarioHabilColombia.fechaLocalBogota(fin);
    let cursor = new Date(desde.getTime() + MS_DIA);
    let habiles = 0;
    while (cursor.getTime() <= hasta.getTime()) {
      if (CalendarioHabilColombia.esDiaHabil(cursor)) habiles++;
      cursor = new Date(cursor.getTime() + MS_DIA);
    }
    return habiles;
  }

  /** Días calendario necesarios desde `inicio` para completar `diasHabiles` hábiles. */
  public static diasCalendarioParaHabiles(inicio: Date, diasHabiles: number): number {
    let dias = 0;
    while (
      CalendarioHabilColombia.contarDiasHabilesEntre(inicio, new Date(inicio.getTime() + dias * MS_DIA)) <
        diasHabiles
    ) {
      dias++;
      if (dias > 60) break;
    }
    return dias;
  }
}
