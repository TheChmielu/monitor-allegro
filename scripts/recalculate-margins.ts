import { calculateAllMargins } from '../src/lib/margin';
import { prisma } from '../src/lib/db';

async function main() {
  console.log('🔄 Starting full margin recalculation with delivery charges...');
  console.log('This will recalculate ALL margins from January 2026 to present');
  console.log('');

  try {
    const count = await calculateAllMargins();
    console.log('');
    console.log(`✅ Successfully recalculated ${count} margin snapshots`);
    console.log('💰 Revenue now includes delivery charges split proportionally');
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
