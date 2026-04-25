'use client';

import { useState, useCallback, useEffect } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
import { Upload, FileSpreadsheet, CheckCircle, Calendar, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';

interface LastUpload {
  filename: string;
  startDate: string | null;
  endDate: string | null;
  uploadedAt: string;
  itemCount: number;
  matchedCount: number;
}

export default function AdsUploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<{ imported: number; matched: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [lastUpload, setLastUpload] = useState<LastUpload | null>(null);

  useEffect(() => {
    // Fetch last upload info
    fetch('/api/ad-reports/last-upload')
      .then((res) => res.json())
      .then((data) => setLastUpload(data))
      .catch(() => {});
  }, [result]); // Refresh when new upload completes

  const handleFile = useCallback((f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  async function handleUpload() {
    if (!file) return;
    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/ad-reports/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();
      if (res.ok) {
        setResult(data);
      } else {
        setError(data.error);
      }
    } catch {
      setError('Błąd przesyłania pliku');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <Header title="Import raportu reklam" />

      <Card className="max-w-2xl">
        <CardHeader>
          <h3 className="font-semibold">Załaduj raport XLSX (Allegro Ads / inne)</h3>
          <p className="text-sm text-slate-500 mt-1">
            Plik zostanie sparsowany i dane dopasowane do ofert Allegro.
          </p>
        </CardHeader>
        <CardContent>
          {lastUpload && (
            <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <h4 className="font-semibold text-sm text-blue-900 mb-2">Ostatni import</h4>
              <div className="space-y-1.5 text-sm text-blue-800">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4" />
                  <span className="font-medium">{lastUpload.filename}</span>
                </div>
                {lastUpload.startDate && lastUpload.endDate && (
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    <span>
                      Okres danych: {format(new Date(lastUpload.startDate), 'd MMM yyyy', { locale: pl })} - {format(new Date(lastUpload.endDate), 'd MMM yyyy', { locale: pl })}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  <span>
                    Wgrano: {format(new Date(lastUpload.uploadedAt), 'd MMM yyyy, HH:mm', { locale: pl })}
                  </span>
                </div>
                <div className="text-xs text-blue-700 mt-2">
                  Zaimportowano {lastUpload.itemCount} wierszy • Dopasowano {lastUpload.matchedCount} ofert
                </div>
              </div>
            </div>
          )}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
              dragOver
                ? 'border-blue-400 bg-blue-50'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            {file ? (
              <div className="flex flex-col items-center gap-2">
                <FileSpreadsheet className="w-10 h-10 text-green-500" />
                <p className="font-medium">{file.name}</p>
                <p className="text-sm text-slate-500">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Upload className="w-10 h-10 text-slate-400" />
                <p className="text-slate-600">Przeciągnij plik XLSX lub kliknij aby wybrać</p>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </div>
            )}
          </div>

          {file && (
            <button
              onClick={handleUpload}
              disabled={uploading}
              className="mt-4 w-full px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium text-sm"
            >
              {uploading ? 'Importowanie...' : 'Importuj dane'}
            </button>
          )}

          {result && (
            <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-green-600" />
              <span className="text-sm text-green-800">
                Zaimportowano {result.imported} wierszy. Dopasowano do ofert: {result.matched}.
              </span>
            </div>
          )}

          {error && (
            <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
              {error}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
