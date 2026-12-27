import assert from 'node:assert/strict';
import test from 'node:test';
import { CONFIG } from '../js/config.js';
import { DataManager } from '../js/data.js';
import { SpecialtyParser } from '../js/ui.js';

const audioUrl = filename =>
  `https://github.com/fdinizf/pagina-prontuario/releases/download/1.0/${encodeURIComponent(filename)}`;

test('hides specialties without episodes without removing them from catalog data', () => {
  const emptySpecialty = {
    id: 'EMPTY',
    syndromes: [{ conditions: [{ episodes: [] }] }]
  };
  const populatedSpecialty = {
    id: 'CARDIO',
    syndromes: [{ conditions: [{ episodes: [{ key: 'IAM.m4a' }] }] }]
  };
  const specialties = [emptySpecialty, populatedSpecialty];

  assert.deepEqual(
    SpecialtyParser.filterSpecialtiesWithEpisodes(specialties),
    [populatedSpecialty]
  );
  assert.deepEqual(specialties, [emptySpecialty, populatedSpecialty]);
});

test('builds tracks from hierarchical catalog entries with matching release assets', () => {
  DataManager.catalog = {
    specialties: [{
      id: 'CARDIO',
      name: 'Cardiologia',
      syndromes: [{
        id: 'SCA',
        name: 'Síndrome coronariana',
        conditions: [{
          id: 'IAM',
          name: 'Infarto',
          episodes: [
            { key: 'IAM.m4a', title: 'Aula de IAM', description: 'Descrição' },
            { key: 'sem-audio.m4a', title: 'Sem áudio' }
          ]
        }]
      }]
    }],
    titles: {},
    rules: []
  };
  DataManager.releaseAssets = [
    { name: 'IAM.m4a', browser_download_url: audioUrl('IAM.m4a') }
  ];

  assert.deepEqual(DataManager.getAllEpisodesFlat(), [{
    key: 'IAM.m4a',
    title: 'Aula de IAM',
    description: 'Descrição',
    sources: [],
    specialty: 'Cardiologia',
    specialtyId: 'CARDIO',
    syndrome: 'Síndrome coronariana',
    syndromeId: 'SCA',
    condition: 'Infarto',
    conditionId: 'IAM',
    conditionPath: 'Cardiologia > Síndrome coronariana > Infarto',
    hierarchyPath: 'CARDIO|||SCA|||IAM',
    url: audioUrl('IAM.m4a')
  }]);
});

test('loadAll adds new valid release audio to the uncategorized catalog section', async () => {
  const catalog = {
    total_episodes: 1,
    specialties: [{
      id: 'CARDIO',
      name: 'Cardiologia',
      syndromes: [{
        id: 'SCA',
        name: 'Síndrome coronariana',
        conditions: [{
          id: 'IAM',
          name: 'Infarto',
          episodes: [{ key: 'IAM.m4a', title: 'Aula de IAM' }]
        }]
      }]
    }]
  };
  const release = {
    assets: [
      { name: 'IAM.m4a', browser_download_url: audioUrl('IAM.m4a') },
      { name: 'new_audio_part.m4a', browser_download_url: audioUrl('new_audio_part.m4a') },
      { name: 'new_audio_part.m4a', browser_download_url: audioUrl('new_audio_part.m4a') },
      { name: 'invalid.txt', browser_download_url: audioUrl('invalid.txt') },
      { name: 'unsafe.m4a', browser_download_url: 'https://example.com/unsafe.m4a' }
    ]
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => new Response(
    JSON.stringify(url === CONFIG.API.RELEASE ? release : catalog),
    { headers: { 'content-type': 'application/json' } }
  );

  try {
    const result = await DataManager.loadAll();
    const newSection = result.catalog.specialties[0];

    assert.equal(newSection.id, 'NOVOS_AUDIOS');
    assert.equal(newSection.name, 'Novos áudios');
    assert.deepEqual(
      newSection.syndromes[0].conditions[0].episodes,
      [{
        key: 'new_audio_part.m4a',
        title: 'new audio part',
        description: '',
        sources: []
      }]
    );
    assert.equal(result.catalog.total_episodes, 2);
    assert.equal(result.episodeCount, 2);

    assert.equal(DataManager.addUncataloguedReleaseAssets(), 0);
    assert.equal(result.catalog.specialties[0].syndromes[0].conditions[0].episodes.length, 1);

    const tracks = DataManager.getAllEpisodesFlat();
    assert.equal(tracks.length, 2);
    assert.deepEqual(
      tracks.map(track => [track.key, track.title]),
      [
        ['new_audio_part.m4a', 'new audio part'],
        ['IAM.m4a', 'Aula de IAM']
      ]
    );
    assert.equal(tracks[0].url, audioUrl('new_audio_part.m4a'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('builds tracks from legacy release assets and applies catalog titles and rules', () => {
  DataManager.catalog = {
    specialties: [],
    titles: { 'IAM.m4a': 'Título editorial' },
    rules: [{ match: '^IAM', module: 'Cardiologia', submodule: 'SCA', complex: 'Infarto' }]
  };
  DataManager.releaseAssets = [
    { name: 'IAM.m4a', browser_download_url: audioUrl('IAM.m4a') },
    { name: 'invalid.txt', browser_download_url: 'https://github.com/fdinizf/pagina-prontuario/releases/download/1.0/invalid.txt' }
  ];

  const tracks = DataManager.getAllEpisodesFlat();

  assert.equal(tracks.length, 1);
  assert.equal(tracks[0].title, 'Título editorial');
  assert.equal(tracks[0].specialty, 'Cardiologia');
  assert.equal(tracks[0].syndrome, 'SCA');
  assert.equal(tracks[0].condition, 'Infarto');
  assert.equal(tracks[0].url, audioUrl('IAM.m4a'));
});
