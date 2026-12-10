import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { ChatPersonInfo } from './chat-person-info';
import { Group, UpdateGroupRequest } from './group';
import { environment } from '../../../environments/environment';

export interface CreateGroupInterface {
  title: string
  idCountry: number | null
  idCity: number | null
  age: number | null
  idLanguage: number | null
}

@Injectable({
  providedIn: 'root'
})
export class ChatService {
  http = inject(HttpClient)
  url = `${environment.apiUrl}Chat`

  getActiveChat() {
    return this.http.get<{ idChat: number | null, isSingleChat: boolean | null }>(`${this.url}/active-chat`, {
      withCredentials: true
    })
  }

  getChatPersonInfo() {
    return this.http.get<ChatPersonInfo>(`${this.url}/person-info`, {
      withCredentials: true
    })
  }

  createGroup(request: CreateGroupInterface) {
    return this.http.post<number>(`${this.url}/create`, request, {
      withCredentials: true
    })
  }

  getGroups(takeGroup: number = 10, cursor?: string | Date | null, cursorId?: number | null) {
    let params = new HttpParams().set('takeGroup', takeGroup)

    if (cursor){
      params = params.set('cursor', typeof cursor === 'string' ? cursor : cursor.toISOString())
      if (cursorId != null) params = params.set('cursorId', cursorId)
    }

    return this.http.get<Group[]>(`${this.url}/get`, {
      params,
      withCredentials: true
    })
  }

  getGroup(idGroup: number) {
    return this.http.get<Group>(`${this.url}/get-group?idGroup=${idGroup}`, {
      withCredentials: true
    })
  }

  updateGroup(group: UpdateGroupRequest) {
    return this.http.put<Group>(`${this.url}/update`, group, {
      withCredentials: true
    })
  }

  deleteGroup(idGroup: number) {
    return this.http.delete(`${this.url}/delete?idGroup=${idGroup}`, {
      withCredentials: true
    })
  }

  finishSingleChat(idGroup: number) {
    return this.http.put(`${this.url}/finish?idChat=${idGroup}`, {}, {
      withCredentials: true
    })
  }
}
