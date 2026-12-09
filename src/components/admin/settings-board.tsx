import { AdminSection } from "./page-header";
import { SettingEditor, type SettingItemView, type UpdateSettingCall } from "./settings-editor";

export type SettingGroupView = {
  id: string;
  title: string;
  description: string;
  items: SettingItemView[];
};

/** P-79: los temas, cada clave con su explicación, su valor actual y su botón para cambiarla. */
export function SettingsBoard({
  groups,
  action,
}: {
  groups: SettingGroupView[];
  action: UpdateSettingCall;
}) {
  return (
    <div className="flex flex-col gap-8">
      {groups.map((group) => (
        <AdminSection
          key={group.id}
          id={`settings-${group.id}`}
          title={group.title}
          description={group.description}
        >
          <ul className="flex flex-col gap-3">
            {group.items.map((item) => (
              <li
                key={item.key}
                className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <p className="font-semibold text-text">{item.label}</p>
                  <p className="type-small text-text-muted">{item.description}</p>
                  {item.loaded ? (
                    <p className="type-h3 break-words text-text tabular-nums">{item.display}</p>
                  ) : (
                    <p className="rounded-lg bg-warning-tint px-3 py-2 type-small text-warning-text">
                      Sin cargar. Mientras falte, lo que depende de este valor no funciona.
                    </p>
                  )}
                  {item.invalid ? (
                    <p role="alert" className="type-small text-danger">
                      Lo guardado no es válido para esta configuración. Cargá un valor nuevo.
                    </p>
                  ) : null}
                  {item.updatedAt ? (
                    <p className="type-small text-text-muted">
                      Último cambio: {item.updatedBy ?? "alguien"} · {item.updatedAtLabel}
                    </p>
                  ) : null}
                </div>
                <SettingEditor
                  key={`${item.key}:${item.updatedAt ?? "new"}`}
                  item={item}
                  action={action}
                />
              </li>
            ))}
          </ul>
        </AdminSection>
      ))}
    </div>
  );
}
