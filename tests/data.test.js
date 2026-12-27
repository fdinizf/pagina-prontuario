import assert from 'node:assert/strict';
import test from 'node:test';
import { DataManager } from '../js/data.js';

const audioUrl = filename =>
  `https://github.com/fdinizf/pagina-prontuario/releases/download/1.0/${encodeURIComponent(filename)}`;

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
