# Medições do P2

Rodada local no Windows x64, com Electron 45.8.2 oculto. [O ensaio](../tests/benchmark.cjs) prepara 1.000 entradas PNG de 256 × 256 a partir de uma mesma imagem sintética e gera WebP. Para o PDF, reúne 36 imagens de 1.400 × 1.400 em ordem. Cada execução usa outro perfil. A comparação com a beta 2 usa uma cópia dos fontes anterior às mudanças do P2.

| Carga | Execução | Tempo | Pico principal | Pico total | Resposta p95 | Máxima | Amostras |
|---|---|---:|---:|---:|---:|---:|---:|
| PDF | Beta 2 | 7,71 s | 199 MiB | 431 MiB | 9 ms | 24 ms | 39 |
| PDF | Processo separado | 9,93 s | 108 MiB | 554 MiB | 4 ms | 297 ms | 199 |
| 1.000 imagens | Beta 2 | 18,64 s | 127 MiB | 438 MiB | 1 ms | 95 ms | 415 |
| 1.000 imagens | 1 por vez | 21,03 s | 112 MiB | 526 MiB | 1 ms | 493 ms | 457 |
| 1.000 imagens | 2 por vez | 15,29 s | 114 MiB | 624 MiB | 1 ms | 158 ms | 331 |
| 1.000 imagens | 4 por vez | 7,92 s | 112 MiB | 824 MiB | 2 ms | 113 ms | 183 |

A coluna de resposta mede uma chamada à janela para ler o layout a cada 40 ms. No PDF o teste alterna entre Conversor e Atividade. A contagem menor de amostras da beta 2 também reflete o tempo em que o processo principal não conseguiu iniciar uma chamada. O p95 isolado não captura essas pausas. Memória medida a cada 100 ms por RSS do processo principal e soma dos conjuntos de trabalho do Electron, que podem contar páginas compartilhadas mais de uma vez.

O isolamento reduziu o uso de memória do processo principal no PDF e permitiu navegar durante a composição. Houve custo de inicialização e aumento do consumo total. Quatro processos reduziram o tempo do lote com custo de memória maior. A opção sequencial permanece o padrão. Uma rodada por cenário, com carga sintética e outras atividades na máquina, serve de referência local. Os tempos podem variar com o formato, o tamanho e o disco.

Para repetir após instalar as dependências, use processos novos no PowerShell.

```powershell
.\node_modules\.bin\electron.cmd tests/benchmark.cjs 1 pdf
foreach ($n in 1,2,4) { .\node_modules\.bin\electron.cmd tests/benchmark.cjs $n }
```
