import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useEmpresaContext } from '@/hooks/useEmpresaContext';

export function useEmpresaCliente() {
  const { user, role, actualRole } = useAuth();
  const { cliente, setCliente } = useEmpresaContext();
  const acceso = useQuery({
    queryKey: ['empresas-cliente', user?.id, actualRole],
    enabled: !!user && role === 'cliente',
    retry: false,
    queryFn: async () => {
      const [perfil, empresas] = await Promise.all([
        supabase.from('profiles').select('empresa_id').eq('id', user!.id).maybeSingle(),
        supabase.from('empresas').select('id, razon_social').order('razon_social'),
      ]);
      if (perfil.error) throw perfil.error;
      if (empresas.error) throw empresas.error;
      const principal = perfil.data?.empresa_id ?? null;
      return { principal, empresas: actualRole === 'cliente' ? empresas.data : empresas.data.filter(e => e.id === principal) };
    },
  });
  const empresas = acceso.data?.empresas ?? [];
  const principal = acceso.data?.principal ?? null;
  const seleccionada = cliente?.userId === user?.id ? cliente?.empresaId : null;
  const empresa = empresas.find(e => e.id === seleccionada) ?? empresas.find(e => e.id === principal) ?? null;

  return {
    empresas,
    empresa,
    principal,
    isPending: acceso.isPending,
    isError: acceso.isError,
    refetch: acceso.refetch,
    selectEmpresa: (empresaId: string) => {
      if (user && empresas.some(e => e.id === empresaId)) setCliente({ userId: user.id, empresaId });
    },
  };
}
