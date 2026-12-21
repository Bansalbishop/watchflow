/**
 * Curated franchise / cinematic universe detection layer.
 * Complements TMDB `belongs_to_collection` so multi-collection universes
 * (e.g., MCU, Middle-earth, Spider-Man sub-series) retain accurate viewing order.
 */

export interface FranchiseResolution {
  franchiseKey: string | null;
  franchiseName: string | null;
  franchiseOrder: number | null;
}

interface CuratedEntry {
  key: string;
  name: string;
  order: number;
}

// Curated TMDB Movie IDs for major cinematic universes / franchises
const CURATED_MOVIE_FRANCHISES: Record<number, CuratedEntry> = {
  // Middle-earth: The Hobbit
  49051: { key: 'universe:hobbit', name: 'The Hobbit Trilogy', order: 1 },
  57158: { key: 'universe:hobbit', name: 'The Hobbit Trilogy', order: 2 },
  122917: { key: 'universe:hobbit', name: 'The Hobbit Trilogy', order: 3 },

  // Middle-earth: The Lord of the Rings
  120: { key: 'universe:lotr', name: 'The Lord of the Rings Trilogy', order: 1 },
  121: { key: 'universe:lotr', name: 'The Lord of the Rings Trilogy', order: 2 },
  122: { key: 'universe:lotr', name: 'The Lord of the Rings Trilogy', order: 3 },

  // Harry Potter
  671: { key: 'collection:1241', name: 'Harry Potter Collection', order: 1 },
  672: { key: 'collection:1241', name: 'Harry Potter Collection', order: 2 },
  673: { key: 'collection:1241', name: 'Harry Potter Collection', order: 3 },
  674: { key: 'collection:1241', name: 'Harry Potter Collection', order: 4 },
  675: { key: 'collection:1241', name: 'Harry Potter Collection', order: 5 },
  767: { key: 'collection:1241', name: 'Harry Potter Collection', order: 6 },
  12444: { key: 'collection:1241', name: 'Harry Potter Collection', order: 7 },
  12445: { key: 'collection:1241', name: 'Harry Potter Collection', order: 8 },

  // John Wick
  245891: { key: 'collection:404609', name: 'John Wick Collection', order: 1 },
  324552: { key: 'collection:404609', name: 'John Wick Collection', order: 2 },
  458156: { key: 'collection:404609', name: 'John Wick Collection', order: 3 },
  603692: { key: 'collection:404609', name: 'John Wick Collection', order: 4 },

  // Mission: Impossible
  954: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 1 },
  955: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 2 },
  956: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 3 },
  56292: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 4 },
  177677: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 5 },
  353081: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 6 },
  575264: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 7 },
  575265: { key: 'collection:87359', name: 'Mission: Impossible Collection', order: 8 },

  // Spider-Man: Raimi Trilogy
  557: { key: 'collection:556', name: 'Spider-Man (Raimi Trilogy)', order: 1 },
  558: { key: 'collection:556', name: 'Spider-Man (Raimi Trilogy)', order: 2 },
  559: { key: 'collection:556', name: 'Spider-Man (Raimi Trilogy)', order: 3 },

  // The Amazing Spider-Man
  1930: { key: 'collection:125574', name: 'The Amazing Spider-Man', order: 1 },
  102382: { key: 'collection:125574', name: 'The Amazing Spider-Man', order: 2 },

  // Spider-Man: MCU Home Trilogy
  315635: { key: 'collection:531241', name: 'Spider-Man (MCU)', order: 1 },
  429617: { key: 'collection:531241', name: 'Spider-Man (MCU)', order: 2 },
  634649: { key: 'collection:531241', name: 'Spider-Man (MCU)', order: 3 },

  // MCU Avengers Films
  24428: { key: 'universe:avengers', name: 'The Avengers Saga', order: 1 },
  99861: { key: 'universe:avengers', name: 'The Avengers Saga', order: 2 },
  299536: { key: 'universe:avengers', name: 'The Avengers Saga', order: 3 },
  299534: { key: 'universe:avengers', name: 'The Avengers Saga', order: 4 },

  // The Dark Knight Trilogy
  272: { key: 'collection:263', name: 'The Dark Knight Trilogy', order: 1 },
  155: { key: 'collection:263', name: 'The Dark Knight Trilogy', order: 2 },
  49026: { key: 'collection:263', name: 'The Dark Knight Trilogy', order: 3 },

  // Dune
  438631: { key: 'collection:726871', name: 'Dune Collection', order: 1 },
  693134: { key: 'collection:726871', name: 'Dune Collection', order: 2 },

  // The Matrix
  603: { key: 'collection:2344', name: 'The Matrix Collection', order: 1 },
  604: { key: 'collection:2344', name: 'The Matrix Collection', order: 2 },
  605: { key: 'collection:2344', name: 'The Matrix Collection', order: 3 },
  624860: { key: 'collection:2344', name: 'The Matrix Collection', order: 4 },

  // Star Wars Skywalker Saga
  11: { key: 'universe:starwars', name: 'Star Wars Saga', order: 4 },
  1891: { key: 'universe:starwars', name: 'Star Wars Saga', order: 5 },
  1892: { key: 'universe:starwars', name: 'Star Wars Saga', order: 6 },
  1893: { key: 'universe:starwars', name: 'Star Wars Saga', order: 1 },
  1894: { key: 'universe:starwars', name: 'Star Wars Saga', order: 2 },
  1895: { key: 'universe:starwars', name: 'Star Wars Saga', order: 3 },
  140607: { key: 'universe:starwars', name: 'Star Wars Saga', order: 7 },
  181808: { key: 'universe:starwars', name: 'Star Wars Saga', order: 8 },
  181812: { key: 'universe:starwars', name: 'Star Wars Saga', order: 9 },
};

export function resolveFranchise(params: {
  tmdbId: number;
  collectionId?: number | null;
  collectionName?: string | null;
  customFranchiseKey?: string | null;
  customFranchiseName?: string | null;
  customFranchiseOrder?: number | null;
}): FranchiseResolution {
  // User override always wins
  if (params.customFranchiseKey) {
    return {
      franchiseKey: params.customFranchiseKey,
      franchiseName: params.customFranchiseName || params.customFranchiseKey,
      franchiseOrder: params.customFranchiseOrder ?? null,
    };
  }

  // Curated universe mapping
  const curated = CURATED_MOVIE_FRANCHISES[params.tmdbId];
  if (curated) {
    return {
      franchiseKey: curated.key,
      franchiseName: curated.name,
      franchiseOrder: params.customFranchiseOrder ?? curated.order,
    };
  }

  // TMDB belongs_to_collection fallback
  if (params.collectionId) {
    return {
      franchiseKey: `collection:${params.collectionId}`,
      franchiseName: params.collectionName || `Collection #${params.collectionId}`,
      franchiseOrder: params.customFranchiseOrder ?? null,
    };
  }

  return {
    franchiseKey: null,
    franchiseName: null,
    franchiseOrder: null,
  };
}
