/** Direcciones del panel del dueño (P-50 a P-53 y la edición). */
export const OWNER_LISTINGS_PATH = "/mi-cuenta/avisos";
export const ownerListingPath = (id: string) => `${OWNER_LISTINGS_PATH}/${id}`;
export const editIndexPath = (id: string) => `${ownerListingPath(id)}/editar`;
export const editStepPath = (id: string, step: EditPathStep) => `${editIndexPath(id)}/${step}`;
export const renewPath = (id: string) => `${ownerListingPath(id)}/renovar`;
export const featurePath = (id: string) => `${ownerListingPath(id)}/destacar`;

/** Secciones de la edición, con la misma dirección en castellano que el quiz. */
export const EDIT_PATH_STEPS = {
  tipo: "type",
  ubicacion: "location",
  caracteristicas: "features",
  condiciones: "conditions",
  fotos: "photos",
  titulo: "title",
} as const;
export type EditPathStep = keyof typeof EDIT_PATH_STEPS;
