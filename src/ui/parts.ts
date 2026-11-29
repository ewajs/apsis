/**
 * What the close-up's part labels say (step 11.2, docs/guides/models.md): each part's name,
 * shared by every spacecraft that has one, and a short note on what it does on that
 * mission. Where each part is pinned comes with the model (`ModelEntry.labels`). Call after
 * the locale is set.
 */
import { msg } from '@lit/localize';

/** A part named on a model, in the visitor's language. */
export type PartText = { part: string; name: string; note: string };

const names: Record<string, () => string> = {
  'high-gain-antenna': () => msg('Antena de alta ganancia', { id: 'part-high-gain-antenna' }),
  'solar-arrays': () => msg('Paneles solares', { id: 'part-solar-arrays' }),
  magnetometer: () => msg('Magnetómetro', { id: 'part-magnetometer' }),
  'main-engine': () => msg('Motor principal', { id: 'part-main-engine' }),
  rtg: () => msg('Generador de radioisótopos (RTG)', { id: 'part-rtg' }),
  'huygens-probe': () => msg('Sonda Huygens', { id: 'part-huygens-probe' }),
  cameras: () => msg('Plataforma de cámaras', { id: 'part-cameras' }),
  'primary-mirror': () => msg('Espejo primario', { id: 'part-primary-mirror' }),
  'secondary-mirror': () => msg('Espejo secundario', { id: 'part-secondary-mirror' }),
  sunshield: () => msg('Parasol', { id: 'part-sunshield' }),
  radiators: () => msg('Radiadores', { id: 'part-radiators' }),
  canadarm2: () => msg('Brazo robótico Canadarm2', { id: 'part-canadarm2' }),
  zvezda: () => msg('Módulo de servicio Zvezda', { id: 'part-zvezda' }),
  kibo: () => msg('Laboratorio japonés Kibo', { id: 'part-kibo' }),
};

/** The twins fly the same parts, and the notes are written for both. */
const voyager: Record<string, () => string> = {
  'high-gain-antenna': () =>
    msg(
      'Mide 3,7 m. Desde más de 20.000 millones de km todavía manda datos, a 160 bits por segundo, que la Red de Espacio Profundo junta con antenas de hasta 70 m.',
      { id: 'part-note-voyager-high-gain-antenna' },
    ),
  magnetometer: () =>
    msg(
      'En la punta de un mástil de 13 m, lejos de la nave. Midió cuándo cada Voyager salió de la burbuja del viento solar al espacio interestelar: la 1 en 2012, la 2 en 2018.',
      { id: 'part-note-voyager-magnetometer' },
    ),
  rtg: () =>
    msg(
      'Tres generadores en la punta de un brazo convierten en electricidad el calor del plutonio-238. Daban unos 470 W al lanzamiento y pierden unos 4 W por año: de a poco se apagan instrumentos.',
      { id: 'part-note-voyager-rtg' },
    ),
  cameras: () =>
    msg(
      'Gira para apuntar las cámaras y otros instrumentos. Las dos fotografiaron Júpiter y Saturno; la Voyager 2 siguió con Urano y Neptuno, y la Voyager 1 sacó en 1990 el Punto Azul Pálido.',
      { id: 'part-note-voyager-cameras' },
    ),
};

const notes: Record<string, Record<string, () => string>> = {
  juno: {
    'high-gain-antenna': () =>
      msg(
        'Mide 2,5 m y apunta a la Tierra para mandar los datos. Con su señal también se mide la gravedad de Júpiter: sus tirones le cambian apenas la frecuencia.',
        { id: 'part-note-juno-high-gain-antenna' },
      ),
    'solar-arrays': () =>
      msg(
        'Tres alas de casi 9 m. Juno es la primera nave a energía solar que llega a Júpiter, donde la luz es 25 veces más débil que acá: dan unos 500 W.',
        { id: 'part-note-juno-solar-arrays' },
      ),
    magnetometer: () =>
      msg(
        'En la punta de un ala, lejos del resto de la nave para no medir su propio magnetismo. Mapea el campo magnético de Júpiter, que nace en lo profundo del planeta.',
        { id: 'part-note-juno-magnetometer' },
      ),
    'main-engine': () =>
      msg(
        'En julio de 2016 encendió 35 minutos para frenar y quedar en órbita de Júpiter. Por una falla en unas válvulas no volvió a usarse para acortar la órbita: Juno da vueltas de 53 días, no de 14.',
        { id: 'part-note-juno-main-engine' },
      ),
  },
  cassini: {
    'high-gain-antenna': () =>
      msg(
        'Mide 4 m. Además de hablar con la Tierra hacía de radar, para ver bajo la bruma de Titán sus lagos de metano, y de escudo contra el polvo al cruzar los anillos.',
        { id: 'part-note-cassini-high-gain-antenna' },
      ),
    'huygens-probe': () =>
      msg(
        'La sonda de la ESA viajó pegada a Cassini hasta diciembre de 2004. El 14 de enero de 2005 bajó en paracaídas a Titán: el aterrizaje más lejano que se hizo.',
        { id: 'part-note-cassini-huygens-probe' },
      ),
    magnetometer: () =>
      msg(
        'En la punta de un mástil de 11 m, lejos de la electrónica. Notó que Encélado tenía atmósfera, y eso llevó a pasar más cerca y descubrir sus géiseres.',
        { id: 'part-note-cassini-magnetometer' },
      ),
    rtg: () =>
      msg(
        'Uno de tres generadores que convierten en electricidad el calor del plutonio-238: unos 880 W al lanzamiento. A Saturno llega 90 veces menos luz que a la Tierra.',
        { id: 'part-note-cassini-rtg' },
      ),
    'main-engine': () =>
      msg(
        'Tiene dos, uno de repuesto. El 1 de julio de 2004 encendió 96 minutos para frenar y quedar en órbita de Saturno.',
        { id: 'part-note-cassini-main-engine' },
      ),
  },
  'voyager-1': voyager,
  'voyager-2': voyager,
  jwst: {
    'primary-mirror': () =>
      msg(
        'Mide 6,5 m: 18 hexágonos de berilio bañados en oro, que refleja muy bien el infrarrojo. Viajó plegado y se abrió en el espacio.',
        { id: 'part-note-jwst-primary-mirror' },
      ),
    'secondary-mirror': () =>
      msg(
        'Recibe la luz del primario y la manda por el agujero del centro a los instrumentos. Sus tres patas se desplegaron en el espacio, y unos motores diminutos lo ajustan.',
        { id: 'part-note-jwst-secondary-mirror' },
      ),
    sunshield: () =>
      msg(
        'Cinco capas finísimas, del tamaño de una cancha de tenis, que tapan el Sol, la Tierra y la Luna. Dejan los espejos por debajo de −220 °C, el frío que necesitan para ver en infrarrojo.',
        { id: 'part-note-jwst-sunshield' },
      ),
    'solar-arrays': () =>
      msg(
        'Siempre de cara al Sol, del lado caliente del parasol: da unos 2 kW, lo que una estufa, para todo el observatorio.',
        { id: 'part-note-jwst-solar-arrays' },
      ),
  },
  iss: {
    'solar-arrays': () =>
      msg(
        'Ocho alas de 35 m de largo que giran para seguir al Sol. Desde 2021 se les suman encima paneles nuevos, más chicos, que se desenrollan (iROSA).',
        { id: 'part-note-iss-solar-arrays' },
      ),
    radiators: () =>
      msg(
        'El calor de los equipos y de la tripulación viaja en amoníaco hasta estos paneles, que lo irradian al espacio: ahí no hay aire que se lo lleve.',
        { id: 'part-note-iss-radiators' },
      ),
    canadarm2: () =>
      msg(
        'Un brazo de 17,6 m hecho en Canadá. Atrapa naves de carga, mueve astronautas y equipos, y “camina” por la estación de un extremo al otro.',
        { id: 'part-note-iss-canadarm2' },
      ),
    zvezda: () =>
      msg(
        'El módulo ruso fue, en 2000, la primera casa de la tripulación. Sus motores, y los de las naves que se acoplan atrás, suben la órbita que el roce con el aire va bajando.',
        { id: 'part-note-iss-zvezda' },
      ),
    kibo: () =>
      msg(
        'El módulo más grande de la estación. Tiene afuera una plataforma para experimentos en el vacío y su propio brazo robótico.',
        { id: 'part-note-iss-kibo' },
      ),
  },
};

/**
 * The parts named on a spacecraft's model, in the visitor's language: those with a name
 * and a note for it (`tests/parts.test.ts` checks every model's are all there).
 */
export function partTexts(spacecraft: string, parts: readonly { part: string }[]): PartText[] {
  return parts.flatMap(({ part }) => {
    const name = names[part];
    const note = notes[spacecraft]?.[part];
    return name && note ? [{ part, name: name(), note: note() }] : [];
  });
}
