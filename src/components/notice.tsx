"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const NOTICES: Record<string, string> = {
  "senha-alterada": "Senha alterada.",
  "conta-excluida": "Sua conta e seus dados foram excluídos.",
  "concurso-criado": "Concurso criado. Agora cadastre as matérias e os tópicos do edital.",
  "edital-lido": "Concurso criado a partir do edital. Confira o conteúdo e as regras; depois, “Preparar com IA” gera materiais e o cronograma.",
  "concurso-salvo": "Concurso salvo.",
  "concurso-adicionado": "Concurso adicionado aos seus. O conteúdo e as regras vêm do catálogo.",
  "concurso-ja-adicionado": "Você já tinha este concurso com este cargo: abrimos o que existe.",
  "concurso-excluido": "Concurso excluído. Seus materiais continuam na biblioteca.",
  "material-criado": "Material criado.",
  "material-salvo": "Material salvo.",
  "material-excluido": "Material excluído.",
  "versao-restaurada": "Versão restaurada. A anterior continua no histórico.",
  "copia-criada": "Cópia criada. Edite à vontade: o original não muda.",
  "compartilhamento-encerrado": "Você saiu do compartilhamento. Cópias que fez continuam suas.",
  "ligacoes-salvas": "Ligações salvas.",
  "cronograma-criado": "Cronograma criado. Abra um dia para ajustar os temas e as leituras.",
  "cronograma-proposto": "A IA propôs um cronograma. Confira e aceite: nada foi criado ainda.",
  "cronograma-excluido": "Cronograma excluído.",
  "cronograma-reorganizado": "Cronograma reorganizado.",
  "nada-a-reorganizar": "Nada para reorganizar: o cronograma já estava em dia.",
  "preferencias-salvas": "Preferências salvas.",
  "dia-excluido": "Dia excluído do cronograma.",
  "prova-extraida": "Prova lida. Confira as questões marcadas e publique.",
  "prova-repetida": "Esta prova já tinha sido enviada: abrimos a que existe.",
  "prova-publicada": "Prova publicada. As questões já estão no banco.",
  "prova-descartada": "Prova descartada.",
  "lista-criada": "Lista criada.",
  "lista-zerada": "Lista zerada. As respostas continuam no seu histórico.",
  "lista-excluida": "Lista excluída.",
  "questao-criada": "Questão criada.",
  "questao-salva": "Questão salva.",
  "questao-excluida": "Questão excluída.",
  "tema-criado": "Tema salvo. Quando quiser, comece uma tentativa.",
  "tema-salvo": "Tema salvo.",
  "tema-excluido": "Tema excluído.",
  "tentativa-excluida": "Tentativa apagada.",
  "retificacao-iniciada": "Retificação começada. Atualize os dados que mudaram e conclua.",
  "retificacao-lendo": "Retificação começada. A IA está lendo o novo PDF.",
  "retificacao-sem-ia": "Retificação começada, mas a IA não conseguiu ler este PDF. Atualize os dados à mão e conclua.",
  "retificacao-aplicada": "Mudanças aplicadas. Confira, ajuste o que faltar e conclua a retificação.",
  "retificacao-concluida": "Retificação registrada. Quem estuda este concurso foi avisado.",
  "retificacao-cancelada": "Retificação cancelada.",
  "retificacao-desfeita": "Mudanças desfeitas e retificação cancelada. O concurso voltou ao que era antes dela.",
};

// One-off messages passed through ?aviso=… after a redirect.
export function Notice() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = searchParams.get("aviso");

  useEffect(() => {
    if (key && NOTICES[key]) {
      toast.success(NOTICES[key]);
      router.replace(pathname, { scroll: false });
    }
  }, [key, pathname, router]);

  return null;
}
