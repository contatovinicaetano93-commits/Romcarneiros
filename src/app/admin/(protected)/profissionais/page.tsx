import { PageHeader } from "@/components/admin/PageHeader";

export default function ProfissionaisPage() {
  return (
    <div>
      <PageHeader
        title="Profissionais"
        description="Escala da temporada — a Amanda aloca na agenda do dia."
      />
      <div className="mt-6 rounded-2xl border border-ink/10 bg-foam p-5 text-sm text-ink/65">
        <p>
          Por enquanto a agenda lista reservas por horário. Quando a escala da equipe estiver
          fechada, cadastre aqui quem atende cabelo, rosto e unhas para a Amanda distribuir o
          chão de loja.
        </p>
      </div>
    </div>
  );
}
