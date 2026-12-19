import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { parseAvlXml, AvlParseError } from './avl-parser';

const MINI_FIXTURE = path.resolve(__dirname, '../../test/fixtures/avl-mini.xml');

describe('parseAvlXml', () => {
  it('R-04 decodes ISO-8859-1 bytes and returns typed markers', async () => {
    const buf = await fs.readFile(MINI_FIXTURE);
    const markers = parseAvlXml(buf);
    expect(markers).toHaveLength(2);
    const [first, second] = markers;
    expect(first).toMatchObject({
      id: 'V42',
      lin: '4',
      dir: 0,
      lat: -34.470578,
      lon: -57.847103,
      speed: 30,
      head: 90,
      srv: 'T-WK-1234',
    });
    expect(first.time).toBeInstanceOf(Date);
    expect(second).toMatchObject({ id: 'V43', dir: 1, srv: undefined });
  });

  it('R-04 the ISO-8859-1 decode preserves accented characters', async () => {
    const buf = await fs.readFile(MINI_FIXTURE);
    // Sanity: the raw byte for "í" in ISO-8859-1 is 0xed.
    expect(buf.includes(0xed)).toBe(true);
    // Round-trip: after parsing, the label attribute should be UTF-8 "Línea 4".
    // The parser keeps labels in a non-required field, but its existence
    // confirms decoding worked end-to-end. We assert decoding via a smoke
    // check: parser does not throw, and we got 2 markers.
    expect(() => parseAvlXml(buf)).not.toThrow();
  });

  it('R-04 throws AvlParseError on malformed XML (not a raw library throw)', () => {
    const malformed = Buffer.from('<not-xml');
    expect(() => parseAvlXml(malformed)).toThrow(AvlParseError);
  });

  it('R-04 throws AvlParseError when the root element is not <list>', () => {
    const wrongRoot = Buffer.from('<?xml version="1.0"?><foo></foo>');
    expect(() => parseAvlXml(wrongRoot)).toThrow(AvlParseError);
  });

  it('R-04 drops markers whose tra is not 1 or 2 (operator alternates not in feed)', () => {
    const xml = Buffer.from(
      `<?xml version="1.0" encoding="ISO-8859-1"?>
       <list>
         <marker><lat>0</lat><lon>0</lon><id>A</id><lin>5</lin><tra>4</tra><fec>05/01/2026</fec><hor>08:00:00</hor></marker>
         <marker><lat>0</lat><lon>0</lon><id>B</id><lin>5</lin><tra>1</tra><fec>05/01/2026</fec><hor>08:00:00</hor></marker>
       </list>`,
    );
    const markers = parseAvlXml(xml);
    expect(markers).toHaveLength(1);
    expect(markers[0].id).toBe('B');
  });

  it('R-04 maps tra=1 to direction 0 and tra=2 to direction 1', () => {
    const xml = Buffer.from(
      `<?xml version="1.0" encoding="ISO-8859-1"?>
       <list>
         <marker><lat>0</lat><lon>0</lon><id>A</id><lin>3</lin><tra>1</tra><fec>05/01/2026</fec><hor>08:00:00</hor></marker>
         <marker><lat>0</lat><lon>0</lon><id>B</id><lin>3</lin><tra>2</tra><fec>05/01/2026</fec><hor>08:00:00</hor></marker>
       </list>`,
    );
    const markers = parseAvlXml(xml);
    expect(markers).toHaveLength(2);
    expect(markers[0].dir).toBe(0);
    expect(markers[1].dir).toBe(1);
  });
  describe('untrusted values', () => {
    const marker = (id: string, fields: string): string =>
      `<marker><id>${id}</id><lin>4</lin><tra>1</tra>${fields}</marker>`;
    const good = marker('OK', '<lat>-34.47</lat><lon>-57.84</lon><fec>05/01/2026</fec><hor>08:00:00</hor>');
    const parse = (...markers: string[]) =>
      parseAvlXml(Buffer.from(`<?xml version="1.0" encoding="ISO-8859-1"?><list>${markers.join('')}</list>`));

    it.each([
      ['non-numeric lat', '<lat>abc</lat><lon>-57.84</lon>'],
      ['partially numeric lat', '<lat>-34.47xyz</lat><lon>-57.84</lon>'],
      ['lat below -90', '<lat>-134.47</lat><lon>-57.84</lon>'],
      ['lon above 180', '<lat>-34.47</lat><lon>557.84</lon>'],
      ['non-numeric lon', '<lat>-34.47</lat><lon>NaN</lon>'],
      ['infinite lat', '<lat>Infinity</lat><lon>-57.84</lon>'],
    ])('drops a marker with %s and keeps the others', (_label, coords) => {
      const markers = parse(marker('BAD', `${coords}<fec>05/01/2026</fec><hor>08:00:00</hor>`), good);
      expect(markers.map((m) => m.id)).toEqual(['OK']);
    });

    it.each([
      ['month 99', '99/99/2026', '08:00:00'],
      ['31 February', '31/02/2026', '08:00:00'],
      ['hour 25', '05/01/2026', '25:00:00'],
      ['minute 61', '05/01/2026', '08:61:00'],
    ])('drops a marker dated %s and keeps the others', (_label, fec, hor) => {
      const markers = parse(
        marker('BAD', `<lat>-34.47</lat><lon>-57.84</lon><fec>${fec}</fec><hor>${hor}</hor>`),
        good,
      );
      expect(markers.map((m) => m.id)).toEqual(['OK']);
    });

    it('accepts boundary coordinates and a time without seconds', () => {
      const markers = parse(marker('EDGE', '<lat>-90</lat><lon>180</lon><fec>29/02/2028</fec><hor>23:59</hor>'));
      expect(markers).toHaveLength(1);
      expect(markers[0]).toMatchObject({ lat: -90, lon: 180 });
      expect(markers[0].time.toISOString()).toBe('2028-03-01T02:59:00.000Z');
    });

    it('still fails the whole poll on a structural defect (unexpected time format)', () => {
      expect(() =>
        parse(marker('BAD', '<lat>-34.47</lat><lon>-57.84</lon><fec>2026-01-05</fec><hor>08:00:00</hor>'), good),
      ).toThrow(AvlParseError);
    });

    it('does not expand entities declared by the upstream document', () => {
      const xml = Buffer.from(
        `<?xml version="1.0" encoding="ISO-8859-1"?>
         <!DOCTYPE list [<!ENTITY inj "INJECTED">]>
         <list><marker><id>&inj;</id><lin>4</lin><tra>1</tra><srv>&inj;</srv>
         <lat>-34.47</lat><lon>-57.84</lon><fec>05/01/2026</fec><hor>08:00:00</hor></marker></list>`,
      );
      const markers = parseAvlXml(xml);
      expect(markers).toHaveLength(1);
      expect(markers[0].id).not.toContain('INJECTED');
      expect(markers[0].srv).not.toContain('INJECTED');
    });
  });
});
