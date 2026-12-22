"""Arcana Native card language: lexer + parser.

A card file looks like:

    card "Persian", {
        set "M7"; number 70
        stage STAGE1; evolvesFrom "Meowth"; hp 100; type COLORLESS
        ability "Large Coin", {
            oncePerTurn
            requires countInPlayWithMove("Pay Day") >= 2
            onActivate { draw 2 }
        }
        move "Greedy Slash", {
            energyCost C, C, C
            onAttack { damage 20 * handSize }
        }
        weakness FIGHTING, X2
        retreatCost 1
    }

Grammar (every statement has the same shape, so new keywords need no parser change):
    statement := NAME [arg ("," arg)*]        ; ends at newline, ";" or "}"
    arg       := [NAME ":"] (expr | block)
    block     := "{" statement* "}"
    expr      := comparison of + - * / terms; terms are numbers, strings,
                 names, or calls like countInPlayWithMove("Pay Day")
Comments: // to end of line.  Nothing here is ever executed as Python or Groovy.
"""
import re

TOKEN = re.compile(r'''
  (?P<ws>[ \t\r]+) | (?P<comment>//[^\n]*) | (?P<nl>\n) |
  (?P<num>\d+) | (?P<str>"(?:[^"\\]|\\.)*") |
  (?P<op>>=|<=|==|!=|&&|\|\||[{}(),:;*/+\-<>!.]) |
  (?P<name>[A-Za-z_][A-Za-z0-9_]*)
''', re.X)


class ArcanaSyntaxError(ValueError):
    pass


def tokenize(src):
    out, pos, line = [], 0, 1
    while pos < len(src):
        m = TOKEN.match(src, pos)
        if not m:
            raise ArcanaSyntaxError(f'line {line}: unexpected character {src[pos]!r}')
        kind = m.lastgroup
        text = m.group()
        if kind == 'nl':
            out.append(('nl', '\n', line))
            line += 1
        elif kind == 'str':
            body = re.sub(r'\\(.)', lambda m: {'n': '\n', 't': '\t'}.get(m.group(1), m.group(1)), text[1:-1])
            out.append(('str', body, line))
        elif kind == 'num':
            out.append(('num', int(text), line))
        elif kind in ('op', 'name'):
            out.append((kind, text, line))
        pos = m.end()
    out.append(('eof', None, line))
    return out


class Parser:
    def __init__(self, src):
        self.t = tokenize(src)
        self.i = 0

    def peek(self, k=0):
        return self.t[self.i + k]

    def next(self):
        tok = self.t[self.i]
        self.i += 1
        return tok

    def accept(self, kind, val=None):
        tok = self.peek()
        if tok[0] == kind and (val is None or tok[1] == val):
            self.i += 1
            return tok
        return None

    def expect(self, kind, val=None):
        tok = self.accept(kind, val)
        if not tok:
            got = self.peek()
            raise ArcanaSyntaxError(f'line {got[2]}: expected {val or kind}, got {got[1]!r}')
        return tok

    def skip_seps(self):
        while self.peek()[0] == 'nl' or self.peek()[:2] == ('op', ';'):
            self.i += 1

    # program / blocks -------------------------------------------------
    def program(self):
        stmts = self.statements(top=True)
        self.expect('eof')
        return stmts

    def statements(self, top=False):
        stmts = []
        while True:
            self.skip_seps()
            tok = self.peek()
            if tok[0] == 'eof' or tok[:2] == ('op', '}'):
                return stmts
            stmts.append(self.statement())

    def block(self):
        self.expect('op', '{')
        body = self.statements()
        self.expect('op', '}')
        return ('block', body)

    def statement(self):
        name_tok = self.expect('name')
        stmt = {'name': name_tok[1], 'args': [], 'kw': {}, 'line': name_tok[2]}
        if self.at_statement_end():
            return stmt
        while True:
            # newline right after a comma is allowed
            while self.peek()[0] == 'nl' and stmt['args']:
                self.i += 1
            if self.peek()[0] == 'name' and self.peek(1)[:2] == ('op', ':'):
                key = self.next()[1]
                self.next()
                stmt['kw'][key] = self.arg()
            else:
                stmt['args'].append(self.arg())
            if self.accept('op', ','):
                continue
            # allow `move "X" { ... }` without a comma before the block
            if self.peek()[:2] == ('op', '{'):
                stmt['args'].append(self.block())
            if not self.at_statement_end():
                tok = self.peek()
                raise ArcanaSyntaxError(f'line {tok[2]}: unexpected {tok[1]!r}')
            return stmt

    def at_statement_end(self):
        tok = self.peek()
        return tok[0] in ('nl', 'eof') or tok[:2] in (('op', ';'), ('op', '}'))

    def arg(self):
        if self.peek()[:2] == ('op', '{'):
            return self.block()
        return self.expr()

    # expressions ------------------------------------------------------
    def expr(self):
        return self.logic()

    def logic(self):
        left = self.compare()
        while self.peek()[:2] in (('op', '&&'), ('op', '||')):
            op = self.next()[1]
            left = ('bin', op, left, self.compare())
        return left

    def compare(self):
        left = self.additive()
        while self.peek()[0] == 'op' and self.peek()[1] in ('>=', '<=', '==', '!=', '>', '<'):
            op = self.next()[1]
            left = ('bin', op, left, self.additive())
        return left

    def additive(self):
        left = self.term()
        while self.peek()[0] == 'op' and self.peek()[1] in ('+', '-'):
            op = self.next()[1]
            left = ('bin', op, left, self.term())
        return left

    def term(self):
        left = self.unary()
        while self.peek()[0] == 'op' and self.peek()[1] in ('*', '/'):
            op = self.next()[1]
            left = ('bin', op, left, self.unary())
        return left

    def unary(self):
        if self.accept('op', '-'):
            return ('bin', '-', ('num', 0), self.unary())
        if self.accept('op', '!'):
            return ('not', self.unary())
        return self.atom()

    def atom(self):
        tok = self.next()
        if tok[0] == 'num':
            return ('num', tok[1])
        if tok[0] == 'str':
            return ('str', tok[1])
        if tok[:2] == ('op', '('):
            e = self.expr()
            self.expect('op', ')')
            return e
        if tok[0] == 'name':
            node = ('name', tok[1])
            # dotted names like owner.hand.size() collapse to one name
            while self.peek()[:2] == ('op', '.'):
                self.next()
                node = ('name', node[1] + '.' + self.expect('name')[1])
            if self.accept('op', '('):
                args = []
                if not self.accept('op', ')'):
                    while True:
                        args.append(self.expr())
                        if self.accept('op', ')'):
                            break
                        self.expect('op', ',')
                return ('call', node[1], args)
            return node
        raise ArcanaSyntaxError(f'line {tok[2]}: unexpected {tok[1]!r}')


def parse(src):
    return Parser(src).program()
