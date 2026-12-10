"""
Importa o Documento-Mestre PALCO (.docx) para o formato de conteúdo da plataforma.

Uso:
    python3 -I scripts/conteudo/importar_documento_mestre.py CAMINHO_DO_DOCX

Gera:
    supabase/conteudo/documento-mestre-v1.json      (conteúdo estruturado, revisável)
    supabase/migrations/20261211000100_conteudo_documento_mestre.sql   (carga inicial)

Todo item entra como "aguardando_aprovacao": só a Aliny aprova (Documento-Mestre,
controle editorial). A carga não sobrescreve itens que já existem no banco, para
não desfazer edições e aprovações feitas pelo painel.
"""

import json
import re
import sys
from pathlib import Path

from docx import Document
from docx.table import Table
from docx.text.paragraph import Paragraph

RAIZ = Path(__file__).resolve().parents[2]
FONTE = 'Documento-Mestre PALCO, versão 1.0, de 10/12/2026'


def limpar(texto: str) -> str:
    texto = texto.replace(' ', ' ').replace('\r', '')
    texto = re.sub(r'[ \t]+', ' ', texto)
    return re.sub(r'\s*\n\s*', '\n', texto).strip()


def ler_documento(caminho: str):
    documento = Document(caminho)
    itens = []
    for filho in documento.element.body.iterchildren():
        tag = filho.tag.split('}')[1]
        if tag == 'p':
            paragrafo = Paragraph(filho, documento)
            texto = limpar(paragrafo.text)
            if texto:
                itens.append({'tipo': 'p', 'estilo': paragrafo.style.name, 'texto': texto})
        elif tag == 'tbl':
            tabela = Table(filho, documento)
            linhas = [[limpar(celula.text) for celula in linha.cells] for linha in tabela.rows]
            itens.append({'tipo': 't', 'linhas': linhas})
    return itens


def eh_titulo(item, nivel=None):
    if item['tipo'] != 'p' or not item['estilo'].startswith('Heading'):
        return False
    return nivel is None or item['estilo'] == f'Heading {nivel}'


def secoes(itens):
    """Divide o documento pelos títulos de nível 1."""
    resultado = {}
    atual = None
    for item in itens:
        if eh_titulo(item, 1):
            atual = item['texto']
            resultado[atual] = []
        elif atual:
            resultado[atual].append(item)
    return resultado


def secao_que_comeca(todas, prefixo):
    for titulo, itens in todas.items():
        if titulo.startswith(prefixo):
            return itens
    raise SystemExit(f'seção não encontrada: {prefixo}')


ROTULOS = [
    ('BASE AUTORAL DOCUMENTADA', 'base_autoral'),
    ('EXEMPLOS FICTÍCIOS', 'exemplo_ficticio'),
    ('PROPOSTA', 'proposta'),
    ('FICHAS DE IMPLEMENTAÇÃO', 'proposta'),
    ('TEXTOS PROPOSTOS', 'proposta'),
]


def rotulo_do_texto(texto: str, padrao='proposta') -> str:
    for prefixo, rotulo in ROTULOS:
        if texto.startswith(prefixo):
            return rotulo
    return padrao


def sem_prefixo_editorial(texto: str) -> str:
    return re.sub(r'^[A-ZÁÉÍÓÚÂÊÔÃÕÇ ,]+ — ', '', texto).strip()


CAMPO = re.compile(r'^([^:]{2,60}?):\s+(.*)$', re.S)


def campo(texto: str):
    """Separa "Rótulo: texto". Devolve (None, texto) quando não há rótulo."""
    encontrado = CAMPO.match(texto)
    if not encontrado or '“' in encontrado.group(1) or '"' in encontrado.group(1):
        return None, texto
    return encontrado.group(1).strip(), encontrado.group(2).strip()


def blocos(itens):
    """Representação genérica: parágrafos, campos com rótulo, listas e tabelas."""
    resultado = []
    lista = None
    for item in itens:
        if item['tipo'] == 't':
            lista = None
            cabecalho, *linhas = item['linhas']
            resultado.append({'tipo': 'tabela', 'cabecalho': cabecalho, 'linhas': linhas})
            continue
        texto = item['texto']
        if eh_titulo(item):
            lista = None
            resultado.append({'tipo': 'subtitulo', 'texto': texto})
        elif texto.startswith('• '):
            if lista is None:
                lista = {'tipo': 'lista', 'itens': []}
                resultado.append(lista)
            lista['itens'].append(texto[2:].strip())
        else:
            lista = None
            rotulo, corpo = campo(texto)
            if rotulo:
                resultado.append({'tipo': 'campo', 'rotulo': rotulo, 'texto': corpo})
            else:
                resultado.append({'tipo': 'paragrafo', 'texto': texto})
    return resultado


def campos_rotulados(itens):
    """Dicionário rótulo → texto, para fichas com campos fixos."""
    resultado = {}
    for item in itens:
        if item['tipo'] == 'p':
            rotulo, corpo = campo(item['texto'])
            if rotulo:
                resultado[rotulo] = corpo
    return resultado


def ate_proximo_titulo(itens, inicio, nivel_max=3):
    fim = inicio
    while fim < len(itens):
        item = itens[fim]
        if item['tipo'] == 'p' and item['estilo'] in [f'Heading {n}' for n in range(1, nivel_max + 1)]:
            break
        fim += 1
    return itens[inicio:fim], fim


def opcoes_do_tipo(texto: str):
    """Interpreta a coluna "Tipo/opções" do diagnóstico, guardando também o texto original."""
    original = texto
    texto = texto.rstrip('.')
    opcional = 'optativa' in texto.lower() or 'opcional' in texto.lower()
    if texto.lower().startswith('múltipla:'):
        corpo = texto.split(':', 1)[1].strip()
        principal, _, observacao = corpo.partition(';')
        opcoes = [opcao.strip() for opcao in principal.split(',') if opcao.strip()]
        return {'tipo': 'multipla', 'opcoes': opcoes, 'dica': observacao.strip() or None, 'opcional': opcional, 'original': original}
    if texto.lower().startswith('aberta'):
        _, _, dica = texto.partition(';')
        return {'tipo': 'aberta', 'opcoes': [], 'dica': dica.strip() or None, 'opcional': opcional, 'original': original}
    partes = [parte.strip() for parte in texto.split(';') if parte.strip()]
    return {'tipo': 'unica', 'opcoes': partes, 'dica': None, 'opcional': opcional, 'original': original}


def importar(caminho_do_docx: str):
    itens = ler_documento(caminho_do_docx)
    todas = secoes(itens)
    saida = []

    def adicionar(secao, chave, tipo, titulo, rotulo, dados):
        saida.append({
            'secao': secao,
            'chave': chave,
            'ordem': len([item for item in saida if item['secao'] == secao]) + 1,
            'tipo': tipo,
            'titulo': titulo,
            'rotulo': rotulo,
            'dados': dados,
        })

    # 1. Metodologia PALCO ------------------------------------------------
    palco = secao_que_comeca(todas, '1. Metodologia PALCO')
    intro = palco[0]['texto']
    tabela = next(item for item in palco if item['tipo'] == 't')
    pilares = []
    for nome_e_proposta, trabalha, aplicacao in tabela['linhas'][1:]:
        nome, _, proposta = nome_e_proposta.replace('\n', ' ').partition(' — ')
        pilares.append({
            'nome': nome.strip().capitalize(),
            'proposta': proposta.strip(),
            'trabalha': trabalha.replace('\n', ' '),
            'aplicacao': aplicacao.replace('\n', ' '),
        })
    adicionar('palco', 'pilares', 'pilares', 'Os três pilares', 'base_autoral',
              {'nota': sem_prefixo_editorial(intro), 'pilares': pilares})

    def subsecao(lista, prefixo):
        for indice, item in enumerate(lista):
            if eh_titulo(item) and item['texto'].startswith(prefixo):
                conteudo, _ = ate_proximo_titulo(lista, indice + 1, nivel_max=2)
                return item['texto'], conteudo
        raise SystemExit(f'subseção não encontrada: {prefixo}')

    titulo, conteudo = subsecao(palco, '1.1.')
    adicionar('palco', 'transformacao', 'texto', 'A transformação', 'base_autoral', {'blocos': blocos(conteudo)})
    titulo, conteudo = subsecao(palco, '1.2.')
    adicionar('palco', 'seis_atos', 'texto', 'Jornada de preparação em seis atos', 'pendencia', {'blocos': blocos(conteudo)})
    titulo, conteudo = subsecao(palco, '1.3.')
    principios = [item['texto'][2:].strip() for item in conteudo if item['tipo'] == 'p' and item['texto'].startswith('• ')]
    combate = next((campo(item['texto'])[1] for item in conteudo if item['tipo'] == 'p' and item['texto'].startswith('O que combate')), '')
    adicionar('palco', 'principios', 'principios', 'Princípios que nunca mudam', 'base_autoral',
              {'principios': principios, 'combate': combate})
    titulo, conteudo = subsecao(palco, '1.4.')
    tabela = next(item for item in conteudo if item['tipo'] == 't')
    dimensoes = [{'nome': nome, 'definicao': definicao.replace('\n', ' '), 'pilares': pilares_.replace('\n', ' ')}
                 for nome, definicao, pilares_ in tabela['linhas'][1:]]
    arquitetura = next((campo(item['texto'])[1] for item in conteudo if item['tipo'] == 'p'), '')
    adicionar('palco', 'dimensoes', 'dimensoes', 'Relação com as cinco dimensões', 'base_autoral',
              {'dimensoes': dimensoes, 'arquitetura': arquitetura})
    titulo, conteudo = subsecao(palco, '1.5.')
    adicionar('palco', 'repertorio', 'texto', 'Inventário de repertório para a IA', 'base_autoral', {'blocos': blocos(conteudo)})

    # 2. Diagnóstico ------------------------------------------------------
    diagnostico = secao_que_comeca(todas, '2. Perguntas do diagnóstico')
    adicionar('diagnostico', 'orientacao', 'texto', 'Como o diagnóstico funciona', 'proposta',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(diagnostico[0]['texto'])}]})
    tabela = next(item for item in diagnostico if item['tipo'] == 't')
    for tema_e_codigo, pergunta, tipo in tabela['linhas'][1:]:
        codigo, _, tema = tema_e_codigo.replace('\n', ' ').partition(' • ')
        adicionar('diagnostico', codigo.strip(), 'pergunta_contexto', f'{codigo.strip()} {tema.strip()}', 'proposta', {
            'codigo': codigo.strip(),
            'tema': tema.strip(),
            'pergunta': pergunta.replace('\n', ' '),
            'resposta': opcoes_do_tipo(tipo.replace('\n', ' ')),
        })
    enunciado_item = next(item for item in diagnostico if item['tipo'] == 'p' and item['texto'].startswith('Enunciado:'))
    texto = campo(enunciado_item['texto'])[1]
    enunciado, _, resto = texto.partition(' 1 = ')
    resto = '1 = ' + resto
    # As regras começam no primeiro ponto seguido de aspas (curvas ou retas).
    corte = re.search(r'\.\s+[“"]', resto)
    texto_da_escala, regras = (resto[:corte.start()], resto[corte.start() + 1:].strip()) if corte else (resto, '')
    niveis = [{'valor': int(valor), 'texto': descricao.strip().rstrip('.')}
              for valor, descricao in re.findall(r'(\d) = (.*?)(?=; \d = |$)', texto_da_escala)]
    adicionar('diagnostico', 'escala', 'escala', 'Escala dos itens pontuáveis', 'proposta', {
        'enunciado': (enunciado.strip()[:1].upper() + enunciado.strip()[1:]).rstrip('.') + '.',
        'niveis': niveis,
        'naoSeAplica': 'Ainda não tive oportunidade / não se aplica',
        'regras': regras,
    })
    dimensao = None
    for item in diagnostico:
        if eh_titulo(item, 3):
            dimensao = item['texto']
        elif item['tipo'] == 'p' and dimensao and re.match(r'^[INPFA]\d — ', item['texto']):
            codigo, _, texto_do_item = item['texto'].partition(' — ')
            adicionar('diagnostico', codigo, 'item_pontuavel', f'{codigo} {dimensao}', 'proposta',
                      {'codigo': codigo, 'dimensao': dimensao, 'texto': texto_do_item.strip()})
    titulo, conteudo = subsecao(diagnostico, '2.3.')
    adicionar('diagnostico', 'video_zero', 'texto', 'Vídeo zero (opcional)', 'proposta', {'blocos': blocos(conteudo)})

    # 3. Índice -----------------------------------------------------------
    indice = secao_que_comeca(todas, '3. Critérios do Índice')
    tabelas = [item for item in indice if item['tipo'] == 't']
    pesos = [{'dimensao': dimensao_, 'itens': itens_, 'peso': int(peso.rstrip('%')), 'sinais': sinais.replace('\n', ' ')}
             for dimensao_, itens_, peso, sinais in tabelas[0]['linhas'][1:]]
    adicionar('indice', 'pesos', 'pesos', 'Pesos e sinais por dimensão', 'proposta',
              {'nota': sem_prefixo_editorial(indice[0]['texto']), 'dimensoes': pesos})
    textos = [item for item in indice if item['tipo'] == 'p']
    adicionar('indice', 'calculo', 'texto', 'Cálculo e respostas em branco', 'proposta',
              {'blocos': blocos([item for item in textos if item['texto'].split(':')[0] in ('Fórmula', 'Exemplo', 'Dados ausentes')])})
    faixas = []
    for faixa, nome, significado in tabelas[1]['linhas'][1:]:
        de, ate = [int(numero) for numero in re.findall(r'\d+', faixa)[:2]]
        faixas.append({'de': de, 'ate': ate, 'nome': nome.replace('\n', ' '), 'significado': significado.replace('\n', ' ')})
    adicionar('indice', 'faixas', 'faixas', 'Faixas do Índice', 'proposta', {'faixas': faixas})
    adicionar('indice', 'plano_e_cuidados', 'texto', 'Plano de ação automático e cuidados', 'proposta',
              {'blocos': blocos([item for item in textos if item['texto'].split(':')[0] in ('Plano de ação automático', 'Cuidado')])})

    # 4. Identidade -------------------------------------------------------
    identidade = secao_que_comeca(todas, '4. Questionário de identidade')
    adicionar('identidade', 'orientacao', 'texto', 'Como o questionário funciona', 'proposta',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(identidade[0]['texto'])}]})
    tabela = next(item for item in identidade if item['tipo'] == 't')
    for numero, (tema, pergunta, boa) in enumerate(tabela['linhas'][1:], start=1):
        adicionar('identidade', f'ID{numero:02d}', 'pergunta_identidade', tema.replace('\n', ' '), 'proposta', {
            'tema': tema.replace('\n', ' '),
            'pergunta': pergunta.replace('\n', ' '),
            'boaResposta': boa.replace('\n', ' '),
        })
    titulo, conteudo = subsecao(identidade, '4.1.')
    passos_texto = conteudo[0]['texto']
    passos = [passo.strip() for passo in re.split(r'\s*\d\.\s+', passos_texto) if passo.strip()]
    regra = campo(conteudo[1]['texto'])[1] if len(conteudo) > 1 else ''
    adicionar('identidade', 'geracao_do_dna', 'regras_dna', 'Como a IA gera o DNA', 'proposta', {'passos': passos, 'regra': regra})

    # 5. Exemplos de DNA --------------------------------------------------
    exemplos = secao_que_comeca(todas, '5. Exemplos de DNA')
    adicionar('dna_exemplos', 'orientacao', 'texto', 'Sobre os exemplos', 'exemplo_ficticio',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(exemplos[0]['texto'])}]})
    for indice_, item in enumerate(exemplos):
        if eh_titulo(item, 2):
            conteudo, _ = ate_proximo_titulo(exemplos, indice_ + 1, nivel_max=2)
            premissa = next((campo(parte['texto'])[1] for parte in conteudo if parte['tipo'] == 'p'), '')
            tabela = next(parte for parte in conteudo if parte['tipo'] == 't')
            numero = item['texto'].split('.')[1].strip()
            titulo_ = item['texto'].split(' ', 1)[1]
            adicionar('dna_exemplos', f'DNA{numero}', 'dna_exemplo', titulo_, 'exemplo_ficticio', {
                'titulo': titulo_,
                'premissa': premissa,
                'itens': [{'item': nome.replace('\n', ' '), 'texto': texto_.replace('\n', ' ')} for nome, texto_ in tabela['linhas'][1:]],
            })

    # 6. Narrativas -------------------------------------------------------
    narrativas = secao_que_comeca(todas, '6. Perguntas orientadoras')
    adicionar('narrativas', 'orientacao', 'texto', 'Como o banco de narrativas funciona', 'proposta',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(narrativas[0]['texto'])}]})
    tabela = next(item for item in narrativas if item['tipo'] == 't')
    for numero, (categoria, perguntas) in enumerate(tabela['linhas'][1:], start=1):
        lista = [pergunta.strip() + '?' for pergunta in perguntas.replace('\n', ' ').split('?') if pergunta.strip()]
        adicionar('narrativas', f'NC{numero:02d}', 'categoria_narrativa', categoria.replace('\n', ' '), 'proposta',
                  {'categoria': categoria.replace('\n', ' '), 'perguntas': lista})
    titulo, conteudo = subsecao(narrativas, '6.1.')
    adicionar('narrativas', 'ficha_e_regras', 'texto', 'Ficha de cada narrativa e regras', 'proposta', {'blocos': blocos(conteudo)})

    # 7. Autoridade -------------------------------------------------------
    autoridade = secao_que_comeca(todas, '7. Atividades de construção')
    adicionar('autoridade', 'orientacao', 'texto', 'As quatro fontes de autoridade', 'proposta',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(autoridade[0]['texto'])}]})
    for indice_, item in enumerate(autoridade):
        if eh_titulo(item, 3):
            conteudo, _ = ate_proximo_titulo(autoridade, indice_ + 1)
            campos_ = campos_rotulados(conteudo)
            numero, titulo_ = item['texto'].split(' ', 1)
            extra = titulo_.startswith('Atividade extra')
            titulo_ = re.sub(r'^Atividade extra — ', '', titulo_)
            titulo_ = titulo_[:1].upper() + titulo_[1:]
            tempo = campos_.get('Tempo / entrega', '')
            adicionar('autoridade', f'AT{numero.rstrip(".").replace("7.", "").zfill(2)}', 'atividade', titulo_, 'proposta', {
                'titulo': titulo_,
                'extra': extra,
                'objetivoEPasso': campos_.get('Objetivo e passo a passo', ''),
                'exemplo': campos_.get('Exemplo', ''),
                'tempo': tempo.split(' • ')[0].strip(),
                'entrega': tempo.split(' • ', 1)[1].strip() if ' • ' in tempo else '',
            })

    # 8. Técnicas ---------------------------------------------------------
    tecnicas = secao_que_comeca(todas, '8. Técnicas e análises')
    adicionar('tecnicas', 'orientacao', 'texto', 'Como a base de técnicas funciona', 'proposta',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(tecnicas[0]['texto'])}]})
    for indice_, item in enumerate(tecnicas):
        if eh_titulo(item, 3) and item['texto'].startswith('FICHA'):
            conteudo, _ = ate_proximo_titulo(tecnicas, indice_ + 1)
            campos_ = campos_rotulados(conteudo)
            numero = int(re.search(r'FICHA (\d+)', item['texto']).group(1))
            titulo_ = item['texto'].split('|', 1)[1].strip()
            adicionar('tecnicas', f'FICHA{numero:02d}', 'ficha', titulo_, 'proposta', {
                'numero': numero,
                'titulo': titulo_,
                'contexto': campos_.get('Contexto', ''),
                'tecnica': campos_.get('Técnica', ''),
                'porQue': campos_.get('Por que pode funcionar', ''),
                'adaptacao': campos_.get('Adaptação', ''),
                'quandoUsar': campos_.get('Quando usar', ''),
                'evitar': campos_.get('Evitar', ''),
                'exemplo': campos_.get('Exemplo', ''),
            })
    titulo, conteudo = subsecao(tecnicas, '8.1.')
    adicionar('tecnicas', 'bastidores', 'texto', 'Bastidores como repertório', 'base_autoral', {'blocos': blocos(conteudo)})

    # 9. Comandos ---------------------------------------------------------
    comandos = secao_que_comeca(todas, '9. Comandos de IA')
    adicionar('comandos', 'instrucao_comum', 'texto', 'Instrução comum aos comandos', 'proposta',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(comandos[0]['texto'])}]})
    for indice_, item in enumerate(comandos):
        if eh_titulo(item, 3):
            conteudo, _ = ate_proximo_titulo(comandos, indice_ + 1)
            numero, finalidade = item['texto'].split(' ', 1)
            lista = [campo(parte['texto'])[1] for parte in conteudo if parte['tipo'] == 'p' and parte['texto'].startswith('Comando')]
            adicionar('comandos', f'CMD{numero.rstrip(".").replace("9.", "").zfill(2)}', 'comandos', finalidade, 'proposta',
                      {'finalidade': finalidade, 'comandos': lista})
    titulo, conteudo = subsecao(comandos, '9.12.')
    for numero, parte in enumerate([parte for parte in conteudo if parte['tipo'] == 'p'], start=1):
        categoria, texto_ = campo(parte['texto'])
        adicionar('comandos', f'RADAR{numero:02d}', 'comando_radar', f'Radar: {categoria}', 'proposta',
                  {'categoria': categoria, 'comando': texto_})

    # 10. IA pessoal ------------------------------------------------------
    ia = secao_que_comeca(todas, '10. Apresentação da IA')
    inicio = [item for item in ia[:6] if item['tipo'] == 'p' and not eh_titulo(item)]
    adicionar('ia_pessoal', 'apresentacao', 'texto', 'Nome, primeira conversa e tom', 'proposta', {'blocos': blocos(inicio)})
    titulo, conteudo = subsecao(ia, '10.1.')
    adicionar('ia_pessoal', 'sempre', 'lista', 'O que sempre faz', 'proposta',
              {'itens': [parte['texto'][2:].strip() for parte in conteudo if parte['tipo'] == 'p' and parte['texto'].startswith('• ')]})
    titulo, conteudo = subsecao(ia, '10.2.')
    adicionar('ia_pessoal', 'nunca', 'lista', 'O que nunca faz', 'proposta',
              {'itens': [parte['texto'][2:].strip() for parte in conteudo if parte['tipo'] == 'p' and parte['texto'].startswith('• ')]})
    titulo, conteudo = subsecao(ia, '10.3.')
    adicionar('ia_pessoal', 'direcao_de_cena', 'texto', 'Direção de cena: padrão de entrega', 'proposta', {'blocos': blocos(conteudo)})

    # 11. Laboratório -----------------------------------------------------
    laboratorio = secao_que_comeca(todas, '11. Exercícios do Laboratório')
    adicionar('laboratorio', 'orientacao', 'texto', 'Como o Laboratório funciona', 'proposta',
              {'blocos': [{'tipo': 'paragrafo', 'texto': sem_prefixo_editorial(laboratorio[0]['texto'])}]})
    for indice_, item in enumerate(laboratorio):
        if eh_titulo(item, 3) and item['texto'].startswith('LAB'):
            conteudo, _ = ate_proximo_titulo(laboratorio, indice_ + 1)
            campos_ = campos_rotulados(conteudo)
            numero = int(re.search(r'LAB (\d+)', item['texto']).group(1))
            titulo_ = item['texto'].split('|', 1)[1].strip()
            meta = next((parte['texto'] for parte in conteudo if parte['tipo'] == 'p' and parte['estilo'] == 'Meta'), '')
            categoria, _, tema = meta.partition(' • ')
            adicionar('laboratorio', f'LAB{numero:02d}', 'exercicio', titulo_, 'proposta', {
                'numero': numero,
                'titulo': titulo_,
                'categoria': categoria.strip(),
                'tema': tema.strip(),
                'objetivo': campos_.get('Objetivo', ''),
                'tecnica': campos_.get('Técnica', ''),
                'exemplo': campos_.get('Exemplo', ''),
                'orientacao': campos_.get('Orientação prática', ''),
                'tempo': campos_.get('Tempo', ''),
                'autoavaliacao': campos_.get('Autoavaliação', ''),
                'video': campos_.get('Vídeo explicativo', ''),
            })
    titulo, conteudo = subsecao(laboratorio, '11.1.')
    adicionar('laboratorio', 'trilha_7_dias', 'texto', 'Trilha sugerida de sete dias', 'proposta', {'blocos': blocos(conteudo)})

    # 12. Apresentação ----------------------------------------------------
    apresentacao = secao_que_comeca(todas, '12. Apresentação, fotos')
    textos = [item for item in apresentacao if item['tipo'] == 'p' and not eh_titulo(item)]
    corpo = [item for item in textos[1:] if not item['texto'].startswith('• ')]
    adicionar('apresentacao', 'textos', 'texto', 'Apresentação, fotos e autorizações', 'proposta', {'blocos': blocos(corpo)})
    titulo, conteudo = subsecao(apresentacao, '12.1.')
    adicionar('apresentacao', 'materiais', 'lista', 'Materiais a reunir', 'pendencia',
              {'itens': [parte['texto'][2:].strip() for parte in conteudo if parte['tipo'] == 'p']})

    # Anexos --------------------------------------------------------------
    for prefixo, chave, titulo_ in [
        ('ANEXO A', 'anexo_a', 'Anexo A: instruções operacionais para a IA'),
        ('ANEXO B', 'anexo_b', 'Anexo B: estrutura de dados e qualidade do produto'),
        ('ANEXO C', 'anexo_c', 'Anexo C: fontes e controle de autoria'),
    ]:
        conteudo = secao_que_comeca(todas, prefixo)
        adicionar('anexos', chave, 'texto', titulo_, 'proposta' if chave != 'anexo_c' else 'base_autoral',
                  {'blocos': blocos(conteudo)})

    return saida


def conferir(itens):
    contagem = {}
    for item in itens:
        contagem[item['tipo']] = contagem.get(item['tipo'], 0) + 1
    esperado = {
        'pergunta_contexto': 17, 'item_pontuavel': 25, 'pergunta_identidade': 18, 'dna_exemplo': 3,
        'categoria_narrativa': 12, 'atividade': 10, 'ficha': 30, 'comandos': 11, 'comando_radar': 9, 'exercicio': 30,
    }
    problemas = [f'{tipo}: {contagem.get(tipo, 0)} (esperado {quantidade})' for tipo, quantidade in esperado.items()
                 if contagem.get(tipo, 0) != quantidade]
    for item in itens:
        vazios = [chave for chave, valor in item['dados'].items() if valor in ('', [], None) and chave not in ('dica',)]
        if item['tipo'] in ('ficha', 'exercicio', 'atividade') and vazios:
            problemas.append(f"{item['chave']}: campos vazios {vazios}")
    return contagem, problemas


def sql_da_carga(itens):
    linhas = [
        '-- Carga inicial do conteúdo da Aliny: ' + FONTE + '.',
        '-- Gerado por scripts/conteudo/importar_documento_mestre.py; não editar à mão.',
        '-- Tudo entra aguardando aprovação. Itens que já existem não são sobrescritos.',
        '',
    ]
    for item in itens:
        dados = json.dumps(item['dados'], ensure_ascii=False)
        if '$conteudo$' in dados:
            raise SystemExit('o conteúdo contém o marcador de citação do SQL')
        titulo = item['titulo'].replace("'", "''")
        linhas.append(
            'insert into public.conteudos (secao, chave, ordem, tipo, titulo, rotulo, dados, situacao, fonte) values ('
            f"'{item['secao']}', '{item['chave']}', {item['ordem']}, '{item['tipo']}', '{titulo}', '{item['rotulo']}', "
            f"$conteudo${dados}$conteudo$::jsonb, 'aguardando_aprovacao', '{FONTE}') on conflict (secao, chave) do nothing;"
        )
    linhas += [
        '',
        '-- A importação é a primeira versão de cada item no histórico.',
        'insert into public.versoes_de_conteudo (conteudo_id, versao, titulo, dados, situacao, acao)',
        "select c.id, c.versao, c.titulo, c.dados, c.situacao, 'importacao' from public.conteudos c",
        'where not exists (select 1 from public.versoes_de_conteudo v where v.conteudo_id = c.id);',
    ]
    return '\n'.join(linhas) + '\n'


def principal():
    if len(sys.argv) != 2:
        raise SystemExit('uso: importar_documento_mestre.py CAMINHO_DO_DOCX')
    itens = importar(sys.argv[1])
    contagem, problemas = conferir(itens)
    if problemas:
        raise SystemExit('Importação com problemas:\n' + '\n'.join(problemas))
    destino_json = RAIZ / 'supabase' / 'conteudo' / 'documento-mestre-v1.json'
    destino_json.parent.mkdir(parents=True, exist_ok=True)
    destino_json.write_text(json.dumps({'fonte': FONTE, 'itens': itens}, ensure_ascii=False, indent=2) + '\n')
    destino_sql = RAIZ / 'supabase' / 'migrations' / '20261211000100_conteudo_documento_mestre.sql'
    destino_sql.write_text(sql_da_carga(itens))
    print(f'{len(itens)} itens importados')
    for tipo, quantidade in sorted(contagem.items()):
        print(f'  {tipo}: {quantidade}')


if __name__ == '__main__':
    principal()
