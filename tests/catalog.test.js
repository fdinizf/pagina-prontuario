import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { CONFIG } from '../js/config.js';
import { DataManager } from '../js/data.js';

const catalogUrl = new URL('../episodes.json', import.meta.url);
const catalog = JSON.parse(await readFile(catalogUrl, 'utf8'));

test('application uses the repository catalog file', () => {
  assert.equal(
    CONFIG.API.CATALOG,
    new URL('../episodes.json', import.meta.url).href
  );

  const appBasePath = new URL(
    '../',
    new URL('../js/config.js', import.meta.url)
  ).pathname;
  assert.equal(CONFIG.ROUTES.HOME, appBasePath);
  assert.equal(CONFIG.ROUTES.CATALOG, `${appBasePath}#catalog`);
});

test('catalog is valid and follows the three-level module hierarchy', () => {
  assert.equal(catalog.specialties.length, 30);
  assert.equal(catalog.total_episodes, 113);
  assert.deepEqual(
    catalog.specialties.slice(-3).map(module => module.name),
    ['GASTROENTEROLOGIA', 'TOXICOLOGIA', 'UTI']
  );

  const gastroenterology = catalog.specialties.find(
    module => module.id === 'GASTROENTEROLOGIA'
  );
  assert.deepEqual(
    gastroenterology.syndromes.map(syndrome => syndrome.name),
    [
      'Doenças do Esôfago',
      'Doenças Gástricas',
      'Doenças Intestinais',
      'Doenças Hepatobiliares',
      'Doenças Pancreáticas',
      'Abdome Inflamatório'
    ]
  );
});

test('every catalog episode becomes a playlist track when its release asset exists', () => {
  const episodes = catalog.specialties.flatMap(specialty =>
    specialty.syndromes.flatMap(syndrome =>
      syndrome.conditions.flatMap(condition =>
        condition.episodes.map(episode => episode.key)
      )
    )
  );

  DataManager.catalog = catalog;
  DataManager.releaseAssets = episodes.map(name => ({
    name,
    browser_download_url: `https://github.com/fdinizf/pagina-prontuario/releases/download/1.0/${encodeURIComponent(name)}`
  }));

  const tracks = DataManager.getAllEpisodesFlat();

  assert.equal(tracks.length, catalog.total_episodes);
  assert.equal(new Set(tracks.map(track => track.key)).size, catalog.total_episodes);
  assert.ok(tracks.every(track => track.url && track.title));
});

test('display titles do not replace release filenames', () => {
  const episodes = catalog.specialties.flatMap(specialty =>
    specialty.syndromes.flatMap(syndrome =>
      syndrome.conditions.flatMap(condition => condition.episodes)
    )
  );

  assert.equal(episodes.length, catalog.total_episodes);
  assert.ok(episodes.every(episode =>
    typeof episode.title === 'string' &&
    episode.title.trim() &&
    episode.title !== episode.key
  ));
  assert.equal(
    episodes.find(episode => episode.key === 'HMEC.-.ACLS.AHA.2025.-.Parte.1.m4a').title,
    'ACLS AHA 2025 — Parte 1'
  );
  assert.equal(
    episodes.find(episode => episode.key === 'NCS.-.SP.1.4.-.Diagnostico_das_sindromes_hipertensivas_na_gestacao.m4a').title,
    'Diagnóstico das Síndromes Hipertensivas na Gestação'
  );

  DataManager.catalog = catalog;
  DataManager.releaseAssets = episodes.map(episode => ({
    name: episode.key,
    browser_download_url: `https://github.com/fdinizf/pagina-prontuario/releases/download/1.0/${encodeURIComponent(episode.key)}`
  }));

  const tracks = DataManager.getAllEpisodesFlat();
  assert.deepEqual(
    tracks.map(track => [track.key, track.title]),
    episodes.map(episode => [episode.key, episode.title])
  );
});

test('UTI stays an independent module with its existing episode mappings', () => {
  const intensiveCare = catalog.specialties.find(module => module.id === 'UTI');
  const episodes = intensiveCare.syndromes.flatMap(syndrome =>
    syndrome.conditions.flatMap(condition => condition.episodes)
  );

  assert.deepEqual(
    episodes.map(episode => episode.key),
    [
      'UTI.-.Epilepsia.e.crises.convulsivas.m4a',
      'UTI.-.IAM.e.AVC.m4a',
      'UTI.-.Trauma.e.multiplas.vitimas.m4a'
    ]
  );
});

test('emergency appendicitis stays under urgent gastroenterology', () => {
  const emergency = catalog.specialties.find(module => module.id === 'UE');
  const gastroenterology = emergency.syndromes.find(
    syndrome => syndrome.id === 'GASTROENTEROLOGIA'
  );
  const appendicitis = gastroenterology.conditions.find(
    condition => condition.id === 'APENDICITE_AGUDA'
  );

  assert.deepEqual(
    appendicitis.episodes.map(episode => episode.key),
    ['TOCE.-.Apendicite_aguda_no_pronto-socorro.m4a']
  );
});

test('appendicitis management stays under the gastrointestinal inflammatory abdomen syndrome', () => {
  const gastroenterology = catalog.specialties.find(
    module => module.id === 'GASTROENTEROLOGIA'
  );
  const inflammatoryAbdomen = gastroenterology.syndromes.find(
    syndrome => syndrome.id === 'ABDOME_INFLAMATORIO'
  );
  const appendicitis = inflammatoryAbdomen.conditions.find(
    condition => condition.id === 'APENDICITE'
  );

  assert.deepEqual(
    appendicitis.episodes.map(episode => episode.key),
    ['TOCE.-.Manejo.de.apendicite.m4a']
  );
});

test('sigmoid volvulus stays under urgent obstructive abdomen', () => {
  const emergency = catalog.specialties.find(module => module.id === 'UE');
  const gastroenterology = emergency.syndromes.find(
    syndrome => syndrome.id === 'GASTROENTEROLOGIA'
  );
  const obstructiveAbdomen = gastroenterology.conditions.find(
    condition => condition.id === 'ABDOME_OBSTRUTIVO'
  );

  assert.deepEqual(
    obstructiveAbdomen.episodes.map(episode => episode.key),
    [
      'TOCE.-.Adbome.obstrutivo.m4a',
      'TOCE.-.Volvo.sigmoide.m4a'
    ]
  );
});
