export type UserRole = 'admin' | 'petugas' | 'tanpa' | null;

export interface WilayahState {
  provinsi: string;
  kabupaten_kota: string;
  kecamatan: string;
  desa_kelurahan: string;
}

export interface DeepLinkFilter {
  key: string;
  value: string;
  nonce: number;
}
