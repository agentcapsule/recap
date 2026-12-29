import { scene01Def } from './scene01';
import { scene02Def } from './scene02';
import { scene03Def } from './scene03';
import { scene04Def } from './scene04';
import { scene05Def } from './scene05';
import { scene06Def } from './scene06';
import { scene07Def } from './scene07';
import { scene08Def } from './scene08';
import { scene09Def } from './scene09';
import { scene10Def } from './scene10';
import type { CompiledSceneDef } from '../../core/SceneRunner';
import type { SceneId } from '../../data/adapter';

export const COMPILED_SCENES: Record<SceneId, CompiledSceneDef> = {
  '01': scene01Def,
  '02': scene02Def,
  '03': scene03Def,
  '04': scene04Def,
  '05': scene05Def,
  '06': scene06Def,
  '07': scene07Def,
  '08': scene08Def,
  '09': scene09Def,
  '10': scene10Def,
};
