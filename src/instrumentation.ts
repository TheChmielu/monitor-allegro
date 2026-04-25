export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const { autoImportAdReportsFromDisk } = await import('./lib/adReports/autoImport');
      await autoImportAdReportsFromDisk();
    } catch (err) {
      console.error('[Ad Reports Auto-Import] Failed:', err);
    }
  }
}
