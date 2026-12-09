# V18 — Interpretação híbrida de plantas

Branch: mvp-importacao-planta. Produção e Supabase preservados.

- Worker local de varredura raster em oito direções, com segunda passagem mais sensível em doze direções se a primeira encontrar menos de 20 candidatos. Sem biblioteca externa e sem chamada paga para detecção.
- PNG prioritário, JPEG de alta qualidade quando o limite de payload exige; imagem analisada em até 1800 px, detector em até 1400 px.
- Candidatos têm coordenadas normalizadas da imagem inteira. A IA classifica as paredes e retorna o bounding box da planta, o perímetro e as coordenadas locais. O backend alinha segmentos compatíveis, aceita candidatos confirmados e só acrescenta automaticamente linhas fortes conectadas nas duas extremidades. A normalização preserva os vãos reconhecidos e recupera polígonos inválidos.
- Uma chamada Responses API (GPT-5.4 mini, reasoning medium, detail high, máximo 14000 tokens de saída), sem retentativa automática.
- Sobreposição da imagem de referência na vista superior, com opacidade ajustável; imagem mantida somente em memória na sessão, não no JSON exportado. Diagnóstico: candidatos, paredes IA, alinhadas, acrescentadas e renderizadas.
- Teste local nas duas imagens fornecidas: 67 candidatos na planta residencial e 59 na comercial com leitura sensível. Candidatos incluem falsos positivos; não são contagem de paredes reais. Teste simulado de fusão: 6 segmentos IA, 2 alinhados, 1 acrescentado, abertura preservada, linha fraca não confirmada descartada. Nenhuma análise paga efetuada no desenvolvimento.
- Pendente: teste ponta a ponta no navegador com OpenAI e comparação visual das duas plantas; precisão arquitetônica não garantida. Compartilhamento de geometria poligonal continua fora do escopo, disponível exportação JSON.
