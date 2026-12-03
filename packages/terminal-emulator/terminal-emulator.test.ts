import { describe, expect, it } from 'vitest';
import { AnsiEscapeParser, AnsiEscapeParserState } from './ansi-escape-parser.js';
import { CommandLineLexer, CommandLineLexerState } from './command-line-lexer.js';

describe('terminal-emulator subsystem', () => {
  it('initializes AnsiEscapeParser and validates digest determinism', async () => {
    const parser = new AnsiEscapeParser();
    expect(await parser.initialize()).toBe(true);
    expect(parser.getState()).toBe(AnsiEscapeParserState.ACTIVE);
    expect(parser.computeDigest('\x1b[32mOK\x1b[0m')).toBe(
      parser.computeDigest('\x1b[32mOK\x1b[0m')
    );

    parser.terminate();
    expect(parser.getState()).toBe(AnsiEscapeParserState.TERMINATED);
  });

  it('processes batches and resets CommandLineLexer via purge', async () => {
    const lexer = new CommandLineLexer({ identifier: 'cli-lexer' });
    await lexer.initialize();
    const out = lexer.processBatch([32, 64]);
    expect(out).toHaveLength(2);
    expect(lexer.getTelemetry().totalOperations).toBe(2);

    lexer.purge();
    expect(lexer.getState()).toBe(CommandLineLexerState.IDLE);
  });
});
