import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeSwitcher } from '../theme-switcher/theme-switcher';

@Component({
  selector: 'home-page',
  imports: [RouterLink, ThemeSwitcher],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {}
