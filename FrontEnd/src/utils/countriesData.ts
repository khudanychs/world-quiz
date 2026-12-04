/**
 * Shared utility for fetching static country datasets (countries-full.json and countries-110m.json).
 * Shares in-flight promises and parsed results across components while respecting HTTP immutable caching.
 */

import { withStaticDataVersion } from './staticAssetVersion';

interface CountryData {
  name: { common: string; official: string };
  cca2: string;
  cca3: string;
  independent: boolean;
  capital?: string[];
  region: string;
  subregion: string;
  languages?: Record<string, string>;
  borders?: string[];
  name_cs?: string;
  name_de?: string;
  languages_cs?: Record<string, string>;
  languages_de?: Record<string, string>;
}

let countriesPromise: Promise<CountryData[]> | null = null;
let loadedCountries: any[] | null = null;

let topologyPromise: Promise<any> | null = null;
let loadedTopology: any | null = null;

/**
 * Fetches countries-full.json with in-memory & in-flight deduplication.
 */
export async function fetchCountriesData(): Promise<any[]> {
  if (loadedCountries) {
    return loadedCountries;
  }

  if (!countriesPromise) {
    countriesPromise = fetch(withStaticDataVersion('/countries-full.json'))
      .then((response) => {
        if (!response.ok) {
          throw new Error(`countries-full.json HTTP ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        loadedCountries = data;
        return data;
      })
      .catch((error) => {
        countriesPromise = null;
        throw error;
      });
  }

  return countriesPromise;
}

/**
 * Fetches countries-110m.json TopoJSON with in-memory & in-flight deduplication.
 */
export async function fetchCountriesTopology(): Promise<any> {
  if (loadedTopology) {
    return loadedTopology;
  }

  if (!topologyPromise) {
    topologyPromise = fetch(withStaticDataVersion('/countries-110m.json'))
      .then((response) => {
        if (!response.ok) {
          throw new Error(`countries-110m.json HTTP ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        loadedTopology = data;
        return data;
      })
      .catch((error) => {
        topologyPromise = null;
        throw error;
      });
  }

  return topologyPromise;
}

export function getLoadedCountriesSync(): any[] | null {
  return loadedCountries;
}

export function getLoadedCountriesTopologySync(): any | null {
  return loadedTopology;
}

/**
 * Clears cached promises and payloads (useful for testing or force-refresh scenarios).
 */
export function clearCountriesCache(): void {
  countriesPromise = null;
  loadedCountries = null;
  topologyPromise = null;
  loadedTopology = null;
}
