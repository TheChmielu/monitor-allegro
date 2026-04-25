import { NextRequest, NextResponse } from 'next/server';
import { getAllegroClient } from '@/lib/allegro/client';

export const dynamic = 'force-dynamic';

interface CategoryData {
  id: string;
  name: string;
  parent?: { id: string };
}

async function getCategoryPath(client: ReturnType<typeof getAllegroClient>, categoryId: string): Promise<string[]> {
  const path: string[] = [];
  let currentId = categoryId;

  // Build path by traversing parent categories (max 10 levels to prevent infinite loop)
  for (let i = 0; i < 10; i++) {
    const data = await client.request<CategoryData>(
      `/sale/categories/${currentId}`
    );

    path.unshift(data.name); // Add to beginning

    if (!data.parent?.id) break;
    currentId = data.parent.id;
  }

  return path;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ categoryId: string }> }
) {
  try {
    const { categoryId } = await params;
    const client = getAllegroClient();

    const path = await getCategoryPath(client, categoryId);
    const fullPath = path.join(' > ');

    return NextResponse.json({
      name: fullPath,
      categoryId,
      path,
    });
  } catch (error) {
    console.error('Category fetch error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch category' },
      { status: 500 }
    );
  }
}
