/**
 * Bun compatibility layer for Node.js
 */

import { spawn, spawnSync } from 'child_process';

export const Bun = {
  spawn: (command: string[], options?: any): any => {
    if (!command || command.length === 0) {
      throw new Error('Command array is empty');
    }
    const cmd = command[0];
    const args = command.slice(1);
    const proc = spawn(cmd as string, args as string[], {
      stdio: options?.stdio || 'pipe',
      cwd: options?.cwd,
      env: options?.env || process.env,
      detached: options?.detached || false,
    });

    // Add unref method for compatibility
    proc.unref = () => {
      (proc as any).unref();
    };

    return proc;
  },

  spawnSync: (command: string[], options?: any): any => {
    if (!command || command.length === 0) {
      throw new Error('Command array is empty');
    }
    const cmd = command[0];
    const args = command.slice(1);
    const proc = spawnSync(cmd as string, args as string[], {
      stdio: options?.stdio || 'pipe',
      cwd: options?.cwd,
      env: options?.env || process.env,
    });

    return {
      stdout: proc.stdout as Buffer,
      stderr: proc.stderr as Buffer,
      exited: proc.status || 0,
    };
  },
};