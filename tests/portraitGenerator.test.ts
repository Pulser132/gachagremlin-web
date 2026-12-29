import { describe, expect, it } from 'vitest';
import { parseArgs, writeAll, type Planned } from '../scripts/lists.ts';
import { nameFromTitle, namesFromSweeps, renderManifest } from '../scripts/portraits.ts';

describe('nameFromTitle', () => {
  it('recovers a name from an allimages underscored filename', () => {
    expect(nameFromTitle('Character_Kafka_Icon.png', 'Character')).toBe('Kafka');
  });

  it('recovers a name from an allpages File: title', () => {
    expect(nameFromTitle('File:Light Cone Nowhere to Run Icon.png', 'Light Cone')).toBe('Nowhere to Run');
  });

  it('keeps punctuation verbatim — the manifest key is the wiki name unchanged', () => {
    expect(nameFromTitle('File:Light Cone Ninja Record: Sound Hunt Icon.png', 'Light Cone')).toBe(
      'Ninja Record: Sound Hunt',
    );
    expect(nameFromTitle("File:Light Cone It's Showtime Icon.png", 'Light Cone')).toBe("It's Showtime");
    expect(nameFromTitle('Character_Dan_Heng_•_Imbibitor_Lunae_Icon.png', 'Character')).toBe(
      'Dan Heng • Imbibitor Lunae',
    );
  });

  it('rejects everything that is not an icon upload', () => {
    // The `Character ` prefix sweep returns ~1200 files; only ~100 are icons.
    expect(nameFromTitle('Character_Kafka_Artwork.png', 'Character')).toBeNull();
    expect(nameFromTitle('Character_Kafka_Splash.png', 'Character')).toBeNull();
    expect(nameFromTitle('File:Light Cone Nowhere to Run.png', 'Light Cone')).toBeNull();
    expect(nameFromTitle('File:Something Else Icon.png', 'Light Cone')).toBeNull();
    // The prefix alone, with no name between the bookends.
    expect(nameFromTitle('File:Character Icon.png', 'Character')).toBeNull();
  });

  it('does not mistake the Light Cone sweep for the Character one', () => {
    expect(nameFromTitle('File:Light Cone Nowhere to Run Icon.png', 'Character')).toBeNull();
  });
});

describe('namesFromSweeps', () => {
  const uploads = [
    'Light_Cone_Ninja_Record_Sound_Hunt.png',
    'Light_Cone_Ninja_Record_Sound_Hunt_Icon.png',
    'Light_Cone_Nowhere_to_Run_Icon.png',
    'Light_Cone_Nowhere_to_Run_Artwork.png',
  ];

  it('takes every icon upload', () => {
    const { icons } = namesFromSweeps('Light Cone', uploads, []);
    expect(icons).toEqual(['Ninja Record Sound Hunt', 'Nowhere to Run']);
  });

  it('recovers a punctuated spelling that redirects to a real upload', () => {
    // The whole reason the redirect sweep exists: `allimages` lists uploads
    // only, and the colon-bearing in-game title was never uploaded.
    const { spellings } = namesFromSweeps('Light Cone', uploads, [
      'File:Light Cone Ninja Record: Sound Hunt Icon.png',
    ]);
    expect(spellings).toEqual(['Ninja Record: Sound Hunt']);
  });

  it('drops a redirect whose own filename was never uploaded', () => {
    // These hash to a directory holding nothing, and Fandom's 404 decoy fires
    // `load` rather than `error` — so an unvouched name paints a placeholder
    // over the glyph instead of falling back to it.
    const { spellings } = namesFromSweeps('Light Cone', uploads, [
      'File:Light Cone Nowhere to Run (Currency Wars) Icon.png',
      'File:Light Cone Nowhere To Run Icon.png', // casing variant — a different file
      'File:Light Cone Somewhere to Hide Icon.png',
    ]);
    expect(spellings).toEqual([]);
  });

  it('does not repeat a name the upload sweep already found', () => {
    const { icons, spellings } = namesFromSweeps('Light Cone', uploads, [
      'File:Light Cone Nowhere to Run Icon.png',
    ]);
    expect(icons).toContain('Nowhere to Run');
    expect(spellings).toEqual([]);
  });
});

describe('renderManifest', () => {
  it('emits a sorted, quoted set under a per-game export name', () => {
    const source = renderManifest('hsr', ['Acheron', "It's Showtime", 'Dan Heng • Imbibitor Lunae']);
    expect(source).toContain('export const HSR_PORTRAIT_NAMES: ReadonlySet<string> = new Set([');
    expect(source).toContain("  'Acheron',");
    expect(source).toContain("  'Dan Heng • Imbibitor Lunae',");
    expect(source).toContain('do not edit by hand');
    expect(source.endsWith(']);\n')).toBe(true);
  });

  it('quotes a name containing an apostrophe without mangling it', () => {
    const source = renderManifest('hsr', ["It's Showtime"]);
    expect(source).toContain('  "It\'s Showtime",');
  });

  it('sorts, even if the caller did not', () => {
    const source = renderManifest('hsr', ['Kafka', 'Acheron']);
    expect(source.indexOf("'Acheron'")).toBeLessThan(source.indexOf("'Kafka'"));
  });
});

describe('parseArgs', () => {
  it('defaults to no force and no summary file', () => {
    expect(parseArgs([])).toEqual({ force: false, summaryFile: null });
  });

  it('recognises --force', () => {
    expect(parseArgs(['--force'])).toEqual({ force: true, summaryFile: null });
  });

  it('recognises --summary-file and takes the following argument as its path', () => {
    expect(parseArgs(['--summary-file', '/tmp/out.json'])).toEqual({
      force: false,
      summaryFile: '/tmp/out.json',
    });
  });

  it('accepts both flags together, in either order', () => {
    expect(parseArgs(['--summary-file', '/tmp/out.json', '--force'])).toEqual({
      force: true,
      summaryFile: '/tmp/out.json',
    });
  });
});

describe('writeAll', () => {
  const planned = (label: string, added: string[], removed: string[] = []): Planned => ({
    summary: { label, added, changed: [], removed, refused: removed.length > 0 },
    path: new URL(`file:///${label}`),
    source: label,
  });
  const written = (lists: Planned[]) => {
    const out: string[] = [];
    writeAll(lists, (_, source) => out.push(source));
    return out;
  };

  it('writes only the lists that differ', () => {
    expect(written([planned('a', ['x']), planned('b', [])])).toEqual(['a']);
  });

  it('writes nothing at all when any list would lose an entry', () => {
    expect(written([planned('a', ['x']), planned('b', [], ['y'])])).toEqual([]);
  });
});
