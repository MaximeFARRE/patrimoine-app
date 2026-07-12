import { ConfirmDialog } from '@/components/dialog';

import type { PrivateAssetDetail } from '../queries';

interface PrivateAssetsConfirmDialogsProps {
  assetToDelete: PrivateAssetDetail | null;
  isPending: boolean;
  onCloseAssetDelete: () => void;
  onCloseValuationDelete: () => void;
  onConfirmAssetDelete: () => void;
  onConfirmValuationDelete: () => void;
  valToDelete: { assetId: number; valuationId: number } | null;
}

export function PrivateAssetsConfirmDialogs({
  assetToDelete,
  isPending,
  onCloseAssetDelete,
  onCloseValuationDelete,
  onConfirmAssetDelete,
  onConfirmValuationDelete,
  valToDelete,
}: PrivateAssetsConfirmDialogsProps) {
  return (
    <>
      {assetToDelete && (
        <ConfirmDialog
          confirmLabel="Supprimer"
          description={`Êtes-vous sûr de vouloir supprimer définitivement l'actif "${assetToDelete.name}" ? Cette action effacera également son historique de valorisation et toutes les associations de quote-part.`}
          isOpen={true}
          isPending={isPending}
          onClose={onCloseAssetDelete}
          onConfirm={onConfirmAssetDelete}
          title="Supprimer l'actif privé"
          tone="danger"
        />
      )}

      {valToDelete && (
        <ConfirmDialog
          confirmLabel="Supprimer"
          description="Voulez-vous vraiment supprimer cette valorisation historique ? La valeur de l'actif sera ramenée à la valorisation précédente."
          isOpen={true}
          isPending={isPending}
          onClose={onCloseValuationDelete}
          onConfirm={onConfirmValuationDelete}
          title="Supprimer la valorisation"
          tone="danger"
        />
      )}
    </>
  );
}
