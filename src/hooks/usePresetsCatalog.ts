import { useState, useEffect, useCallback, useMemo } from 'react';
import type { ShopPresetTemplate } from '../types/shop';
import { SHOP_PRESETS } from '../data/presets';
import { apiRequest } from '../utils/api';

const DEFAULT_PRESETS_LIST: ShopPresetTemplate[] = Object.values(SHOP_PRESETS).map((p) => ({
  ...p,
  isBuiltIn: true,
}));

export function usePresetsCatalog() {
  const [presetsList, setPresetsList] = useState<ShopPresetTemplate[]>(DEFAULT_PRESETS_LIST);
  const [loading, setLoading] = useState(false);

  const refreshPresets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ ok: boolean; presets: ShopPresetTemplate[] }>('/api/presets');
      if (Array.isArray(res.presets) && res.presets.length > 0) {
        setPresetsList(res.presets);
      }
    } catch {
      // Keep built-in defaults seamlessly when offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPresets();
  }, [refreshPresets]);

  const presetsMap = useMemo<Record<string, ShopPresetTemplate>>(() => {
    const map: Record<string, ShopPresetTemplate> = {};
    for (const preset of presetsList) {
      map[preset.type] = preset;
    }
    return map;
  }, [presetsList]);

  const savePreset = useCallback(
    async (
      token: string | null,
      preset: ShopPresetTemplate
    ): Promise<{ ok: boolean; preset?: ShopPresetTemplate; error?: string }> => {
      if (!token) return { ok: false, error: 'Super Admin session required.' };
      try {
        const res = await apiRequest<{
          ok: boolean;
          preset: ShopPresetTemplate;
          presets: ShopPresetTemplate[];
        }>(`/api/superadmin/presets/${encodeURIComponent(preset.type)}`, {
          method: 'PUT',
          body: preset,
          adminToken: token,
        });
        if (Array.isArray(res.presets) && res.presets.length > 0) {
          setPresetsList(res.presets);
        } else if (res.preset) {
          setPresetsList((prev) => {
            const exists = prev.some((p) => p.type === res.preset.type);
            return exists
              ? prev.map((p) => (p.type === res.preset.type ? res.preset : p))
              : [...prev, res.preset];
          });
        }
        return { ok: true, preset: res.preset };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to save shop preset',
        };
      }
    },
    []
  );

  const deletePreset = useCallback(
    async (token: string | null, type: string): Promise<{ ok: boolean; error?: string }> => {
      if (!token) return { ok: false, error: 'Super Admin session required.' };
      try {
        const res = await apiRequest<{ ok: boolean; presets: ShopPresetTemplate[] }>(
          `/api/superadmin/presets/${encodeURIComponent(type)}`,
          {
            method: 'DELETE',
            adminToken: token,
          }
        );
        if (Array.isArray(res.presets) && res.presets.length > 0) {
          setPresetsList(res.presets);
        } else {
          setPresetsList((prev) => prev.filter((p) => p.type !== type));
        }
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to delete shop category',
        };
      }
    },
    []
  );

  const resetBuiltInPresets = useCallback(
    async (token: string | null): Promise<{ ok: boolean; error?: string }> => {
      if (!token) return { ok: false, error: 'Super Admin session required.' };
      try {
        const res = await apiRequest<{ ok: boolean; presets: ShopPresetTemplate[] }>(
          '/api/superadmin/presets/reset',
          {
            method: 'POST',
            adminToken: token,
          }
        );
        if (Array.isArray(res.presets) && res.presets.length > 0) {
          setPresetsList(res.presets);
        }
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to reset built-in presets',
        };
      }
    },
    []
  );

  return {
    presetsList,
    presetsMap,
    loading,
    refreshPresets,
    savePreset,
    deletePreset,
    resetBuiltInPresets,
  };
}
